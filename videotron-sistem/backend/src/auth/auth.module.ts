import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Injectable,
  Module,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import * as bcrypt from 'bcrypt';
import { randomInt, randomUUID } from 'crypto';
import type { Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.module';
import { MailService, maskEmailAddress } from '../mail/mail.module';
import { Public } from '../common/decorators/public.decorator';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/decorators/current-user.decorator';
import {
  assertValidUploadedImageFile,
  buildUploadedPhotoPath,
  createPhotoMulterOptions,
  getUploadsRootDir,
} from '../common/utils/multer-photo.config';
import {
  ChangeOwnPasswordDto,
  LoginDto,
  RefreshTokenDto,
  ResendTwoFactorDto,
  VerifyTwoFactorDto,
} from './dto/auth.dto';
import {
  ACCESS_TOKEN_COOKIE_NAME,
  JwtPayload,
  JwtStrategy,
  REFRESH_TOKEN_COOKIE_NAME,
} from './strategies/jwt.strategy';

const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 hari
const OTP_TTL_SECONDS = 5 * 60; // 5 menit
const OTP_RESEND_COOLDOWN_SECONDS = 60; // 60 detik jeda kirim ulang
const MAX_OTP_RESENDS = 3;
const MAX_OTP_CHALLENGE_TRIES = 5;

export interface TwoFactorTempPayload {
  sub: string;
  challengeId: string;
  type: '2fa_pending';
}

interface TwoFactorSessionData {
  userId: string;
  challengeId: string;
  otpHash: string;
  attempts: number;
  resendCount: number;
  lastSentAt: number;
}

interface IpLockState {
  attempts: number;
  lockedUntilMs: number | null;
}

/**
 * Aturan penguncian bertahap (Progressive Lockout):
 * - 5x gagal  -> kunci sementara 5 menit
 * - 8x gagal  -> kunci sementara 15 menit
 * - 10x+ gagal -> kunci sementara 60 menit pada setiap kegagalan berikutnya
 */
export function resolveProgressiveLockoutMinutes(
  failedAttempts: number,
): number {
  if (failedAttempts >= 10) return 60;
  if (failedAttempts === 8) return 15;
  if (failedAttempts === 5) return 5;
  return 0;
}

export function getNextLockThresholdInfo(failedAttempts: number): {
  remainingBeforeLock: number;
  nextLockMinutes: number;
} {
  if (failedAttempts < 5) {
    return { remainingBeforeLock: 5 - failedAttempts, nextLockMinutes: 5 };
  }
  if (failedAttempts < 8) {
    return { remainingBeforeLock: 8 - failedAttempts, nextLockMinutes: 15 };
  }
  if (failedAttempts < 10) {
    return { remainingBeforeLock: 10 - failedAttempts, nextLockMinutes: 60 };
  }
  return { remainingBeforeLock: 0, nextLockMinutes: 60 };
}

function formatDurationId(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins > 0 && secs > 0) return `${mins} menit ${secs} detik`;
  if (mins > 0) return `${mins} menit`;
  return `${secs} detik`;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    private readonly mailService: MailService,
  ) {}

  private getAccessSecret(): string {
    return (
      this.configService.get<string>('JWT_SECRET') ??
      'visitiga-media-jwt-secret-key-prd-v1-1-2026'
    );
  }

  private getRefreshSecret(): string {
    return (
      this.configService.get<string>('JWT_REFRESH_SECRET') ??
      'visitiga-media-jwt-refresh-secret-key-prd-v1-1-2026'
    );
  }

  private getTwoFactorSecret(): string {
    return (
      this.configService.get<string>('JWT_2FA_SECRET') ??
      this.getAccessSecret()
    );
  }

  private throwLockedException(
    lockedUntil: Date,
    failedAttempts: number,
    scope = 'Akun',
  ): never {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((lockedUntil.getTime() - Date.now()) / 1000),
    );

    throw new HttpException(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        error: 'Too Many Requests',
        message: `${scope} dikunci sementara selama ${formatDurationId(retryAfterSeconds)} akibat ${failedAttempts}x percobaan gagal berturut-turut.`,
        failedAttempts,
        retryAfterSeconds,
        lockedUntil: lockedUntil.toISOString(),
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private async checkIdentifierIpLock(identifierKey: string): Promise<void> {
    const state = await this.redisService.getJson<IpLockState>(identifierKey);
    if (state?.lockedUntilMs && state.lockedUntilMs > Date.now()) {
      this.throwLockedException(
        new Date(state.lockedUntilMs),
        state.attempts,
        'Akses login dari perangkat ini',
      );
    }
  }

  private async recordUnknownIdentifierFailure(
    identifierKey: string,
  ): Promise<never> {
    const prev = await this.redisService.getJson<IpLockState>(identifierKey);
    const attempts = (prev?.attempts ?? 0) + 1;
    const lockMinutes = resolveProgressiveLockoutMinutes(attempts);
    const lockedUntilMs =
      lockMinutes > 0 ? Date.now() + lockMinutes * 60 * 1000 : null;

    await this.redisService.setJson(
      identifierKey,
      { attempts, lockedUntilMs },
      2 * 60 * 60, // simpan riwayat 2 jam di Redis
    );

    if (lockedUntilMs) {
      this.throwLockedException(
        new Date(lockedUntilMs),
        attempts,
        'Akses login',
      );
    }

    const nextInfo = getNextLockThresholdInfo(attempts);
    throw new UnauthorizedException({
      statusCode: HttpStatus.UNAUTHORIZED,
      error: 'Unauthorized',
      message: `Username atau password salah. Sisa ${nextInfo.remainingBeforeLock} percobaan sebelum dikunci sementara (${nextInfo.nextLockMinutes} menit).`,
      failedAttempts: attempts,
      remainingAttemptsBeforeLock: nextInfo.remainingBeforeLock,
    });
  }

  private async recordUserFailureAndEnforceLock(
    userId: string,
    currentFailedAttempts: number,
    reasonMessage: string,
  ): Promise<never> {
    const nextAttempts = currentFailedAttempts + 1;
    const lockMinutes = resolveProgressiveLockoutMinutes(nextAttempts);
    const lockedUntil =
      lockMinutes > 0
        ? new Date(Date.now() + lockMinutes * 60 * 1000)
        : null;

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        failedLoginAttempts: nextAttempts,
        ...(lockedUntil ? { lockedUntil } : {}),
      },
    });

    if (lockedUntil) {
      this.throwLockedException(lockedUntil, nextAttempts, 'Akun Anda');
    }

    const nextInfo = getNextLockThresholdInfo(nextAttempts);
    throw new UnauthorizedException({
      statusCode: HttpStatus.UNAUTHORIZED,
      error: 'Unauthorized',
      message: `${reasonMessage} Sisa ${nextInfo.remainingBeforeLock} percobaan sebelum akun dikunci sementara (${nextInfo.nextLockMinutes} menit).`,
      failedAttempts: nextAttempts,
      remainingAttemptsBeforeLock: nextInfo.remainingBeforeLock,
    });
  }

  private generateSixDigitOtp(): string {
    return randomInt(100000, 1000000).toString();
  }

  private async issueTokens(
    user: AuthenticatedUser & { email?: string; avatarUrl?: string | null },
  ) {
    const sid = randomUUID();
    const accessPayload: JwtPayload = {
      sub: user.id,
      username: user.username,
      role: user.role,
      sid,
      type: 'access',
    };

    const refreshPayload: JwtPayload = {
      sub: user.id,
      username: user.username,
      role: user.role,
      sid,
      type: 'refresh',
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, {
        secret: this.getAccessSecret(),
        expiresIn: '24h',
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: this.getRefreshSecret(),
        expiresIn: '7d',
      }),
    ]);

    const hashedRefresh = await bcrypt.hash(refreshToken, 10);
    await this.redisService.set(
      `auth:refresh:${user.id}:${sid}`,
      hashedRefresh,
      REFRESH_TTL_SECONDS,
    );

    return {
      sid,
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: '24h',
      user,
    };
  }

  private async assertNoDifferentActiveBrowserSession(
    activeAccessToken: string | undefined,
    targetUserId: string,
  ): Promise<void> {
    if (!activeAccessToken?.trim()) return;
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(
        activeAccessToken.trim(),
        { secret: this.getAccessSecret(), ignoreExpiration: true },
      );
    } catch {
      return;
    }
    if (!payload?.sub || (payload.type && payload.type !== 'access')) {
      return;
    }
    if (payload.sub === targetUserId) {
      return;
    }
    const refreshKey = payload.sid
      ? `auth:refresh:${payload.sub}:${payload.sid}`
      : `auth:refresh:${payload.sub}`;
    const [activeRefresh, existingUser] = await Promise.all([
      this.redisService.get(refreshKey),
      this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true },
      }),
    ]);
    if (activeRefresh && existingUser) {
      throw new ConflictException(
        'Masih ada sesi akun lain yang aktif di browser ini. Silakan logout dari sesi sebelumnya terlebih dahulu sebelum masuk ke akun lain.',
      );
    }
  }

  // Tahap 1 Login: Validasi kredensial + progressive lockout -> kirim OTP Email wajib untuk seluruh role
  async login(
    dto: LoginDto,
    clientIp = 'unknown',
    activeAccessToken?: string,
  ) {
    const normalizedInput = dto.username.trim();
    const unknownKey = `auth:fail:unknown:${clientIp}:${normalizedInput.toLowerCase()}`;

    await this.checkIdentifierIpLock(unknownKey);

    let user = await this.prisma.user.findUnique({
      where: { username: normalizedInput },
    });
    if (!user) {
      const matchedByEmail = await this.prisma.user.findMany({
        where: { email: normalizedInput.toLowerCase() },
        take: 2,
      });
      if (matchedByEmail.length > 1) {
        throw new BadRequestException(
          'Email ini dipakai oleh beberapa akun. Silakan login menggunakan username akun tujuan.',
        );
      }
      user = matchedByEmail[0] ?? null;
    }

    if (!user) {
      return this.recordUnknownIdentifierFailure(unknownKey);
    }

    // Cek apakah akun sedang terkunci sementara
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      this.throwLockedException(
        user.lockedUntil,
        user.failedLoginAttempts,
        'Akun Anda',
      );
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.password);
    if (!isPasswordValid) {
      return this.recordUserFailureAndEnforceLock(
        user.id,
        user.failedLoginAttempts,
        'Username atau password salah.',
      );
    }

    await this.assertNoDifferentActiveBrowserSession(
      activeAccessToken,
      user.id,
    );

    // Kredensial tahap 1 valid -> wajib lanjut verifikasi 2FA Email OTP (seluruh pengguna ADMIN, GUDANG, PIC)
    const challengeId = randomUUID();
    const otpCode = this.generateSixDigitOtp();
    const otpHash = await bcrypt.hash(otpCode, 10);

    const sessionData: TwoFactorSessionData = {
      userId: user.id,
      challengeId,
      otpHash,
      attempts: 0,
      resendCount: 0,
      lastSentAt: Date.now(),
    };

    await this.redisService.setJson(
      `auth:2fa:${challengeId}`,
      sessionData,
      OTP_TTL_SECONDS,
    );

    const tempPayload: TwoFactorTempPayload = {
      sub: user.id,
      challengeId,
      type: '2fa_pending',
    };

    const tempToken = await this.jwtService.signAsync(tempPayload, {
      secret: this.getTwoFactorSecret(),
      expiresIn: '5m',
    });

    await this.mailService.sendTwoFactorOtpEmail({
      userId: user.id,
      toEmail: user.email,
      userName: user.name,
      otpCode,
      expiresInMinutes: 5,
    });

    const isDevWithoutSmtp =
      !this.configService.get<string>('SMTP_HOST')?.trim() &&
      this.configService.get<string>('NODE_ENV')?.toLowerCase() !==
        'production';

    return {
      requiresTwoFactor: true,
      method: 'EMAIL_OTP',
      maskedEmail: maskEmailAddress(user.email),
      tempToken,
      expiresInSeconds: OTP_TTL_SECONDS,
      resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      message: `Kode OTP 6 digit telah dikirim ke email ${maskEmailAddress(user.email)}.`,
      ...(isDevWithoutSmtp ? { devOtpPreview: otpCode } : {}),
    };
  }

  // Tahap 2 Login: Verifikasi 6-digit Email OTP + proteksi brute-force progresif
  async verifyTwoFactor(
    dto: VerifyTwoFactorDto,
    activeAccessToken?: string,
  ) {
    let payload: TwoFactorTempPayload;
    try {
      payload = await this.jwtService.verifyAsync<TwoFactorTempPayload>(
        dto.tempToken,
        { secret: this.getTwoFactorSecret() },
      );
    } catch {
      throw new UnauthorizedException(
        'Token sesi 2FA tidak valid atau sudah kedaluwarsa (5 menit). Silakan login kembali.',
      );
    }

    if (payload.type !== '2fa_pending' || !payload.challengeId) {
      throw new UnauthorizedException('Token sesi 2FA tidak valid.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });
    if (!user) {
      throw new UnauthorizedException('Pengguna tidak ditemukan.');
    }

    await this.assertNoDifferentActiveBrowserSession(
      activeAccessToken,
      user.id,
    );

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      this.throwLockedException(
        user.lockedUntil,
        user.failedLoginAttempts,
        'Akun Anda',
      );
    }

    const redisKey = `auth:2fa:${payload.challengeId}`;
    const session =
      await this.redisService.getJson<TwoFactorSessionData>(redisKey);

    if (!session || session.userId !== user.id) {
      throw new UnauthorizedException(
        'Kode OTP sudah tidak berlaku, telah digunakan, atau kedaluwarsa. Silakan login ulang.',
      );
    }

    const isOtpValid = await bcrypt.compare(dto.otpCode, session.otpHash);
    if (!isOtpValid) {
      const updatedChallengeAttempts = session.attempts + 1;
      if (updatedChallengeAttempts >= MAX_OTP_CHALLENGE_TRIES) {
        await this.redisService.del(redisKey);
      } else {
        await this.redisService.setJson(
          redisKey,
          { ...session, attempts: updatedChallengeAttempts },
          OTP_TTL_SECONDS,
        );
      }

      return this.recordUserFailureAndEnforceLock(
        user.id,
        user.failedLoginAttempts,
        'Kode verifikasi OTP salah.',
      );
    }

    // OTP valid -> hapus sesi OTP (single-use) & reset seluruh counter gagal login!
    await this.redisService.del(redisKey);

    const updatedUser = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        avatarUrl: true,
        role: true,
        branch: true,
      },
    });

    return this.issueTokens(updatedUser);
  }

  // Kirim ulang Email OTP dengan pembatasan cooldown 60 detik & maks 3x resend per sesi
  async resendTwoFactorOtp(dto: ResendTwoFactorDto) {
    let payload: TwoFactorTempPayload;
    try {
      payload = await this.jwtService.verifyAsync<TwoFactorTempPayload>(
        dto.tempToken,
        { secret: this.getTwoFactorSecret() },
      );
    } catch {
      throw new UnauthorizedException(
        'Sesi 2FA telah kedaluwarsa. Silakan ulangi proses login dari awal.',
      );
    }

    if (payload.type !== '2fa_pending' || !payload.challengeId) {
      throw new UnauthorizedException('Token sesi 2FA tidak valid.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });
    if (!user) {
      throw new UnauthorizedException('Pengguna tidak ditemukan.');
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      this.throwLockedException(
        user.lockedUntil,
        user.failedLoginAttempts,
        'Akun Anda',
      );
    }

    const redisKey = `auth:2fa:${payload.challengeId}`;
    const session =
      await this.redisService.getJson<TwoFactorSessionData>(redisKey);

    if (!session || session.userId !== user.id) {
      throw new UnauthorizedException(
        'Sesi OTP tidak ditemukan atau telah berakhir. Silakan login kembali.',
      );
    }

    const elapsedSeconds = Math.floor((Date.now() - session.lastSentAt) / 1000);
    if (elapsedSeconds < OTP_RESEND_COOLDOWN_SECONDS) {
      const waitSeconds = OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds;
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'Too Many Requests',
          message: `Mohon tunggu ${waitSeconds} detik sebelum meminta pengiriman ulang kode OTP.`,
          retryAfterSeconds: waitSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (session.resendCount >= MAX_OTP_RESENDS) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'Too Many Requests',
          message:
            'Batas pengiriman ulang OTP (maksimal 3 kali) telah tercapai. Silakan ulangi login.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const newOtpCode = this.generateSixDigitOtp();
    const newOtpHash = await bcrypt.hash(newOtpCode, 10);

    await this.redisService.setJson(
      redisKey,
      {
        ...session,
        otpHash: newOtpHash,
        attempts: 0,
        resendCount: session.resendCount + 1,
        lastSentAt: Date.now(),
      },
      OTP_TTL_SECONDS,
    );

    await this.mailService.sendTwoFactorOtpEmail({
      userId: user.id,
      toEmail: user.email,
      userName: user.name,
      otpCode: newOtpCode,
      expiresInMinutes: 5,
    });

    const isDevWithoutSmtp =
      !this.configService.get<string>('SMTP_HOST')?.trim() &&
      this.configService.get<string>('NODE_ENV')?.toLowerCase() !==
        'production';

    return {
      requiresTwoFactor: true,
      method: 'EMAIL_OTP',
      maskedEmail: maskEmailAddress(user.email),
      expiresInSeconds: OTP_TTL_SECONDS,
      resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      remainingResends: MAX_OTP_RESENDS - (session.resendCount + 1),
      message: `Kode OTP baru telah dikirim ulang ke ${maskEmailAddress(user.email)}.`,
      ...(isDevWithoutSmtp ? { devOtpPreview: newOtpCode } : {}),
    };
  }

  async refresh(dto: { refreshToken: string }) {
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(
        dto.refreshToken,
        {
          secret: this.getRefreshSecret(),
        },
      );
    } catch {
      throw new UnauthorizedException(
        'Refresh token tidak valid atau sudah kedaluwarsa.',
      );
    }

    if (payload.type !== 'refresh') {
      throw new UnauthorizedException('Tipe refresh token tidak valid.');
    }

    const redisRefreshKey = payload.sid
      ? `auth:refresh:${payload.sub}:${payload.sid}`
      : `auth:refresh:${payload.sub}`;
    const storedHash = await this.redisService.get(redisRefreshKey);
    if (!storedHash) {
      throw new UnauthorizedException(
        'Sesi refresh token tidak ditemukan atau sudah logout.',
      );
    }

    const matches = await bcrypt.compare(dto.refreshToken, storedHash);
    if (!matches) {
      throw new UnauthorizedException('Refresh token telah dicabut.');
    }

    await this.redisService.del(redisRefreshKey);

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        avatarUrl: true,
        role: true,
        branch: true,
        lockedUntil: true,
        failedLoginAttempts: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Pengguna tidak lagi terdaftar.');
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      this.throwLockedException(
        user.lockedUntil,
        user.failedLoginAttempts,
        'Akun Anda',
      );
    }

    return this.issueTokens({
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      avatarUrl: user.avatarUrl,
      role: user.role,
      branch: user.branch,
    });
  }

  async logout(userId: string, sid?: string) {
    if (sid) {
      await this.redisService.del(`auth:refresh:${userId}:${sid}`);
    } else {
      await this.redisService.del(`auth:refresh:${userId}`);
    }
    return { message: 'Berhasil logout dan sesi refresh token telah dihapus.' };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        avatarUrl: true,
        role: true,
        branch: true,
        twoFactorEnabled: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!user) {
      throw new UnauthorizedException('Pengguna tidak ditemukan.');
    }

    return user;
  }

  async getBrowserSession(userId: string, token: string) {
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: this.getAccessSecret(),
      });
    } catch {
      throw new UnauthorizedException('Sesi login tidak valid atau kedaluwarsa.');
    }

    if (payload.sub !== userId) {
      throw new UnauthorizedException('Sesi pengguna tidak cocok.');
    }

    if (payload.sid) {
      const activeRefresh = await this.redisService.get(
        `auth:refresh:${userId}:${payload.sid}`,
      );
      if (!activeRefresh) {
        throw new UnauthorizedException('Sesi telah logout atau berakhir.');
      }
    }

    const user = await this.getProfile(userId);
    return {
      sid: payload.sid,
      accessToken: token,
      user,
    };
  }

  async changeOwnPassword(userId: string, dto: ChangeOwnPasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      throw new UnauthorizedException('Pengguna tidak ditemukan.');
    }

    const isCurrentValid = await bcrypt.compare(
      dto.currentPassword,
      user.password,
    );
    if (!isCurrentValid) {
      throw new BadRequestException('Password saat ini tidak sesuai.');
    }

    if (dto.newPassword.trim().length < 6) {
      throw new BadRequestException(
        'Password baru minimal 6 karakter dan tidak boleh hanya berisi spasi.',
      );
    }

    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException(
        'Password baru harus berbeda dari password saat ini.',
      );
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, 10);
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        password: hashedPassword,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    await this.redisService.del(`auth:refresh:${userId}`);

    return {
      message: 'Password akun Anda berhasil diperbarui dan di-hash ulang.',
    };
  }

  async updateProfileAvatar(userId: string, file?: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException(
        'Berkas foto profil wajib diunggah (.jpg, .jpeg, atau .png maks 5MB).',
      );
    }

    const existing = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, avatarUrl: true },
    });
    if (!existing) {
      throw new UnauthorizedException('Pengguna tidak ditemukan.');
    }

    const avatarUrl = buildUploadedPhotoPath(file.filename, 'avatars');
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        avatarUrl: true,
        role: true,
        branch: true,
        twoFactorEnabled: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (existing.avatarUrl?.startsWith('/uploads/avatars/')) {
      const oldFilename = path.basename(existing.avatarUrl);
      const oldPath = path.join(getUploadsRootDir(), 'avatars', oldFilename);
      try {
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      } catch {
        // Ignore cleanup failure for old avatar file
      }
    }

    return {
      message: 'Foto profil berhasil diperbarui.',
      user: updated,
    };
  }
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private getCookieOptions(maxAgeMs?: number) {
    const isProd = process.env.NODE_ENV === 'production';
    const frontendUrl = process.env.FRONTEND_URL ?? '';
    const isHttpsFrontend = frontendUrl
      .split(',')
      .some((u) => u.trim().startsWith('https://'));
    const configuredSameSite = process.env.COOKIE_SAME_SITE?.toLowerCase();
    const sameSite: 'strict' | 'lax' | 'none' =
      configuredSameSite === 'strict' ||
      configuredSameSite === 'lax' ||
      configuredSameSite === 'none'
        ? configuredSameSite
        : isProd || isHttpsFrontend
          ? 'none'
          : 'lax';
    const secure = isProd || isHttpsFrontend || sameSite === 'none';

    return {
      httpOnly: true,
      secure,
      sameSite,
      path: '/',
      ...(maxAgeMs !== undefined ? { maxAge: maxAgeMs } : {}),
    };
  }

  private getTabRefreshCookieName(sid?: string): string | null {
    if (!sid || !/^[0-9a-f-]{36}$/i.test(sid)) return null;
    return `${REFRESH_TOKEN_COOKIE_NAME}_${sid}`;
  }

  private setAuthCookies(
    res: Response,
    sid: string,
    accessToken: string,
    refreshToken: string,
  ) {
    // Session HttpOnly cookie (tanpa maxAge agar otomatis terhapus saat browser ditutup)
    res.cookie(ACCESS_TOKEN_COOKIE_NAME, accessToken, this.getCookieOptions());
    const tabRefreshName = this.getTabRefreshCookieName(sid);
    if (tabRefreshName) {
      res.cookie(
        tabRefreshName,
        refreshToken,
        this.getCookieOptions(REFRESH_TTL_SECONDS * 1000),
      );
    }
    res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, this.getCookieOptions());
  }

  private clearAuthCookies(res: Response, sid?: string) {
    const baseOpts = this.getCookieOptions();
    res.clearCookie(ACCESS_TOKEN_COOKIE_NAME, baseOpts);
    res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, baseOpts);
    const tabRefreshName = this.getTabRefreshCookieName(sid);
    if (tabRefreshName) {
      res.clearCookie(tabRefreshName, baseOpts);
    }
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto, @Req() req: Request) {
    const clientIp =
      (req.headers['x-forwarded-for'] as string | undefined)
        ?.split(',')[0]
        ?.trim() ??
      req.ip ??
      'unknown';
    const activeAccessToken = req.cookies?.[ACCESS_TOKEN_COOKIE_NAME] as
      | string
      | undefined;
    return this.authService.login(dto, clientIp, activeAccessToken);
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('2fa/verify')
  @HttpCode(HttpStatus.OK)
  async verifyTwoFactor(
    @Body() dto: VerifyTwoFactorDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const activeAccessToken = req.cookies?.[ACCESS_TOKEN_COOKIE_NAME] as
      | string
      | undefined;
    const session = await this.authService.verifyTwoFactor(
      dto,
      activeAccessToken,
    );
    this.setAuthCookies(
      res,
      session.sid,
      session.accessToken,
      session.refreshToken,
    );
    return {
      sid: session.sid,
      accessToken: session.accessToken,
      tokenType: session.tokenType,
      expiresIn: session.expiresIn,
      user: session.user,
    };
  }

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @Post('2fa/resend')
  @HttpCode(HttpStatus.OK)
  resendTwoFactor(@Body() dto: ResendTwoFactorDto) {
    return this.authService.resendTwoFactorOtp(dto);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: Request,
    @Body() dto: RefreshTokenDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const requestedCookieName = this.getTabRefreshCookieName(dto?.sid);
    const sidCookieToken = requestedCookieName
      ? (req.cookies?.[requestedCookieName] as string | undefined)
      : undefined;
    const legacyCookieToken = req.cookies?.[REFRESH_TOKEN_COOKIE_NAME] as
      | string
      | undefined;
    const token = sidCookieToken || dto?.refreshToken || legacyCookieToken;
    if (!token) {
      throw new UnauthorizedException('Refresh token tidak ditemukan.');
    }
    const session = await this.authService.refresh({ refreshToken: token });
    if (dto?.sid && dto.sid !== session.sid) {
      this.clearAuthCookies(res, dto.sid);
    }
    this.setAuthCookies(
      res,
      session.sid,
      session.accessToken,
      session.refreshToken,
    );
    return {
      sid: session.sid,
      accessToken: session.accessToken,
      tokenType: session.tokenType,
      expiresIn: session.expiresIn,
      user: session.user,
    };
  }

  private extractSidFromRequest(req: Request): string | undefined {
    const authHeader = req.headers.authorization;
    const rawToken =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : (req.cookies?.[ACCESS_TOKEN_COOKIE_NAME] as string | undefined);
    if (!rawToken) return undefined;
    try {
      const tokenParts = rawToken.split('.');
      if (tokenParts.length === 3) {
        const decoded = JSON.parse(
          Buffer.from(tokenParts[1], 'base64url').toString('utf8'),
        ) as { sid?: string };
        return decoded.sid;
      }
    } catch {
      // Ignore malformed optional payload
    }
    return undefined;
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @CurrentUser('id') userId: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const sid = this.extractSidFromRequest(req);
    this.clearAuthCookies(res, sid);
    return this.authService.logout(userId, sid);
  }

  @Get('session')
  async getBrowserSession(
    @CurrentUser('id') userId: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const authHeader = req.headers.authorization;
    const token =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : (req.cookies?.[ACCESS_TOKEN_COOKIE_NAME] as string | undefined);
    if (!token) {
      throw new UnauthorizedException('Token sesi tidak ditemukan.');
    }
    try {
      return await this.authService.getBrowserSession(userId, token);
    } catch (err) {
      this.clearAuthCookies(res, this.extractSidFromRequest(req));
      throw err;
    }
  }

  @Get('me')
  me(@CurrentUser('id') userId: string) {
    return this.authService.getProfile(userId);
  }

  @Patch('change-password')
  changeOwnPassword(
    @CurrentUser('id') userId: string,
    @Body() dto: ChangeOwnPasswordDto,
  ) {
    return this.authService.changeOwnPassword(userId, dto);
  }

  @Patch('profile/avatar')
  @UseInterceptors(
    FileInterceptor('photo', createPhotoMulterOptions('avatars')),
  )
  async uploadProfileAvatar(
    @CurrentUser('id') userId: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    await assertValidUploadedImageFile(file);
    return this.authService.updateProfileAvatar(userId, file);
  }
}

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({}),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
