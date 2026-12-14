import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PartialType } from '@nestjs/mapped-types';
import {
  Role,
  SiteStatus,
  TicketStatus,
  VerificationStatus,
  VideotronSite,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.module';
import { EventsGateway } from '../events/events.module';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/decorators/current-user.decorator';
import {
  ACCESS_TOKEN_COOKIE_NAME,
  type JwtPayload,
} from '../auth/strategies/jwt.strategy';

const RUSTDESK_ENC_PREFIX = 'enc:v1:';
const PC_ONLINE_THRESHOLD_MS = 90_000;

function isBlockedInternalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === 'metadata.google.internal' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (
    host.startsWith('127.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.')
  ) {
    return true;
  }
  const match172 = host.match(/^172\.(\d{1,3})\./);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

const SAFE_MEDIAMTX_PATH_REGEX =
  /^[a-zA-Z0-9][a-zA-Z0-9_-]*(?:\/[a-zA-Z0-9][a-zA-Z0-9_-]*)*$/;

export function assertSafeRtspUrl(rawUrl?: string | null): string | null {
  if (rawUrl === undefined || rawUrl === null) return null;
  const trimmed = rawUrl.trim().replace(/^\/+/, '');
  if (!trimmed) return null;

  // Izinkan path/slug MediaMTX yang aman tanpa skema URL (mis. cam-01 atau bandung/site-01)
  if (!trimmed.includes(':') && !trimmed.includes('..')) {
    if (trimmed.length <= 100 && SAFE_MEDIAMTX_PATH_REGEX.test(trimmed)) {
      return trimmed;
    }
    throw new BadRequestException(
      'Format path MediaMTX tidak valid. Gunakan huruf, angka, "-", "_", atau "/" (contoh: nvr-01 atau site-bandung/cam-01).',
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new BadRequestException(
      'URL CCTV tidak valid. Gunakan path MediaMTX, URL rtsp://, rtsps://, atau HTTPS HLS (.m3u8) yang sah.',
    );
  }

  if (
    parsed.protocol !== 'rtsp:' &&
    parsed.protocol !== 'rtsps:' &&
    parsed.protocol !== 'https:'
  ) {
    throw new BadRequestException(
      'Protokol URL CCTV tidak diizinkan. Gunakan path MediaMTX, rtsp://, rtsps://, atau https://.',
    );
  }

  if (!parsed.hostname || isBlockedInternalHost(parsed.hostname)) {
    throw new BadRequestException(
      'Host URL CCTV diblokir karena mengarah ke alamat loopback atau jaringan internal.',
    );
  }

  return trimmed;
}

export class CreateVideotronSiteDto {
  @IsString()
  @IsNotEmpty({ message: 'Nama titik lokasi videotron wajib diisi.' })
  name: string;

  @IsString()
  @IsNotEmpty({ message: 'Alamat/lokasi videotron wajib diisi.' })
  location: string;

  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude: number;

  @IsOptional()
  @IsEnum(SiteStatus)
  status?: SiteStatus;

  @IsOptional()
  @IsString()
  cctvUrl?: string;

  @IsOptional()
  @IsString()
  rustdeskId?: string;

  @IsOptional()
  @IsString()
  rustdeskPassword?: string;
}

export class UpdateVideotronSiteDto extends PartialType(
  CreateVideotronSiteDto,
) { }

export class UpdateSiteCctvDto {
  @IsOptional()
  @IsString()
  cctvUrl?: string | null;
}

export class VerifySiteDto {
  @IsIn([VerificationStatus.VERIFIED, VerificationStatus.NEEDS_REVISION], {
    message: 'Status verifikasi harus VERIFIED atau NEEDS_REVISION.',
  })
  verificationStatus: 'VERIFIED' | 'NEEDS_REVISION';

  @IsOptional()
  @IsString()
  verificationNotes?: string;
}

export class SiteHeartbeatDto {
  @IsOptional()
  @IsEnum(SiteStatus)
  status?: SiteStatus;

  @IsOptional()
  @IsString()
  agentNotes?: string;

  @IsOptional()
  @IsString()
  rustdeskId?: string;

  @IsOptional()
  @IsBoolean()
  rustdeskRunning?: boolean;
}

export class MediaMtxAuthDto {
  @IsOptional()
  @IsString()
  user?: string;

  @IsOptional()
  @IsString()
  password?: string;

  @IsOptional()
  @IsString()
  token?: string;

  @IsOptional()
  @IsString()
  ip?: string;

  @IsOptional()
  @IsString()
  action?: string;

  @IsOptional()
  @IsString()
  path?: string;

  @IsOptional()
  @IsString()
  query?: string;
}

@Injectable()
export class NocService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    private readonly eventsGateway: EventsGateway,
    private readonly jwtService: JwtService,
  ) { }

  private getRustdeskAesKey(): Buffer {
    const secret =
      this.configService.get<string>('RUSTDESK_ENCRYPTION_KEY') ??
      this.configService.get<string>('JWT_SECRET') ??
      'visitiga-media-jwt-secret-key-prd-v1-1-2026';
    return createHash('sha256').update(secret).digest();
  }

  private encryptRustdeskId(rawId?: string | null): string | null {
    if (rawId === undefined || rawId === null) return null;
    const trimmed = rawId.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith(RUSTDESK_ENC_PREFIX)) return trimmed;

    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.getRustdeskAesKey(), iv);
    const encrypted = Buffer.concat([
      cipher.update(trimmed, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return `${RUSTDESK_ENC_PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  private decryptRustdeskId(stored?: string | null): string | null {
    if (!stored) return null;
    if (!stored.startsWith(RUSTDESK_ENC_PREFIX)) {
      return stored;
    }
    const payload = stored.slice(RUSTDESK_ENC_PREFIX.length);
    const [ivHex, tagHex, dataHex] = payload.split(':');
    if (!ivHex || !tagHex || !dataHex) return null;

    try {
      const decipher = createDecipheriv(
        'aes-256-gcm',
        this.getRustdeskAesKey(),
        Buffer.from(ivHex, 'hex'),
      );
      decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(dataHex, 'hex')),
        decipher.final(),
      ]);
      return decrypted.toString('utf8');
    } catch {
      return null;
    }
  }

  decryptRustdeskForTicket(
    stored: string | null | undefined,
    canReveal: boolean,
  ): string | null {
    if (!canReveal) return null;
    return this.decryptRustdeskId(stored);
  }

  private getAgentSecret(): string {
    return (
      this.configService.get<string>('NOC_AGENT_SECRET') ??
      'visitiga-noc-agent-secret-2026'
    );
  }

  async getSiteAgentConfig(siteId: string) {
    const site = await this.prisma.videotronSite.findUnique({
      where: { id: siteId },
    });
    if (!site) {
      throw new NotFoundException(
        `Titik videotron dengan ID "${siteId}" tidak ditemukan.`,
      );
    }

    const agentToken = this.jwtService.sign(
      { sub: site.id, siteId: site.id, type: 'noc-agent' },
      { secret: this.getAgentSecret(), expiresIn: '365d' },
    );

    return {
      siteId: site.id,
      siteName: site.name,
      agentToken,
      intervalSeconds: 30,
      onlineThresholdSeconds: Math.round(PC_ONLINE_THRESHOLD_MS / 1000),
      rustdeskId: this.decryptRustdeskId(site.rustdeskId),
    };
  }

  assertHeartbeatAuthorized(
    siteId: string,
    agentKey?: string,
    authHeader?: string,
    cookieToken?: string,
  ): void {
    const expectedSecret = this.getAgentSecret();

    if (agentKey && expectedSecret) {
      const a = Buffer.from(agentKey.trim(), 'utf8');
      const b = Buffer.from(expectedSecret.trim(), 'utf8');
      if (a.length === b.length && timingSafeEqual(a, b)) {
        return;
      }
    }

    const bearer =
      authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    // Cek token scoped khusus site agent (ditandatangani oleh NOC_AGENT_SECRET)
    if (bearer && expectedSecret) {
      try {
        const agentPayload = this.jwtService.verify<{
          type?: string;
          siteId?: string;
        }>(bearer, { secret: expectedSecret });
        if (
          agentPayload?.type === 'noc-agent' &&
          agentPayload?.siteId === siteId
        ) {
          return;
        }
      } catch {
        // Lanjut periksa token sesi user internal
      }
    }

    const jwtToken = cookieToken || bearer;
    if (jwtToken) {
      try {
        const secret =
          this.configService.get<string>('JWT_SECRET') ??
          'visitiga-media-jwt-secret-key-prd-v1-1-2026';
        const payload = this.jwtService.verify<JwtPayload>(jwtToken, {
          secret,
        });
        const allowed: string[] = [Role.PIC, Role.SUPER_ADMIN];
        if (payload?.sub && allowed.includes(payload.role)) {
          return;
        }
      } catch {
        // Fall through to UnauthorizedException
      }
    }

    throw new UnauthorizedException(
      'Heartbeat NOC ditolak: sertakan token agent site, x-noc-agent-key, atau sesi autentikasi PIC/Super Admin yang sah.',
    );
  }

  private enrichSite<T extends VideotronSite>(
    site: T,
    canRevealRustdesk = true,
  ) {
    const hlsBase = (
      this.configService.get<string>('MEDIAMTX_HLS_BASE_URL') ??
      'http://localhost:8888'
    ).replace(/\/$/, '');
    const webrtcBase = (
      this.configService.get<string>('MEDIAMTX_WEBRTC_BASE_URL') ??
      'http://localhost:8889'
    ).replace(/\/$/, '');

    let streamSlug: string | null = null;
    let hlsUrl: string | null = null;
    let webrtcUrl: string | null = null;

    if (site.cctvUrl) {
      const trimmedCctv = site.cctvUrl.trim();
      if (/^https:\/\//i.test(trimmedCctv)) {
        const cleanHttps = trimmedCctv.replace(/\/+$/, '');
        hlsUrl = /\.m3u8(\?.*)?$/i.test(trimmedCctv)
          ? trimmedCctv
          : `${cleanHttps}/index.m3u8`;
        webrtcUrl = null;
      } else {
        try {
          const parsed = new URL(trimmedCctv);
          streamSlug = parsed.pathname.replace(/^\/+/, '') || null;
        } catch {
          streamSlug = trimmedCctv.replace(/^\/+|\/+$/g, '') || null;
        }
        hlsUrl = streamSlug ? `${hlsBase}/${streamSlug}/index.m3u8` : null;
        webrtcUrl = streamSlug ? `${webrtcBase}/${streamSlug}` : null;
      }
    }

    const decryptedRustdesk = canRevealRustdesk
      ? this.decryptRustdeskId(site.rustdeskId)
      : null;
    const decryptedPassword = canRevealRustdesk
      ? this.decryptRustdeskId(site.rustdeskPassword)
      : null;

    const lastHeartbeatAt = site.lastPingAt
      ? site.lastPingAt.toISOString()
      : null;
    const pcOnline = site.lastPingAt
      ? Date.now() - site.lastPingAt.getTime() <= PC_ONLINE_THRESHOLD_MS
      : false;
    const pcStatus: 'ONLINE' | 'OFFLINE' | 'WAITING' = !site.lastPingAt
      ? 'WAITING'
      : pcOnline
        ? 'ONLINE'
        : 'OFFLINE';

    return {
      ...site,
      lastHeartbeatAt,
      pcOnline,
      pcStatus,
      rustdeskId: decryptedRustdesk,
      rustdeskPassword: decryptedPassword,
      hasRustdeskPassword: Boolean(site.rustdeskPassword),
      rustdeskProtected: Boolean(site.rustdeskId || site.rustdeskPassword) && !canRevealRustdesk,
      // FR-08: One-Click RustDesk Remote URI
      rustdeskUri: decryptedRustdesk ? `rustdesk://${decryptedRustdesk}` : null,
      // Expose di root objek agar sesuai dengan DTO frontend sekaligus menjaga streamUrls
      hlsUrl,
      webrtcUrl,
      // FR-07: Multi-Brand CCTV Real-Time Streaming via MediaMTX (WebRTC & HLS < 2s)
      streamUrls: site.cctvUrl
        ? {
          rtspUrl: site.cctvUrl,
          webrtcUrl,
          hlsUrl,
        }
        : null,
    };
  }

  async findAllSites(status?: SiteStatus, currentUser?: AuthenticatedUser) {
    const [sites, activePicSiteIds] = await Promise.all([
      this.prisma.videotronSite.findMany({
        where: status ? { status } : undefined,
        include: {
          verifiedBy: {
            select: { id: true, name: true, username: true, role: true },
          },
          _count: {
            select: {
              tickets: {
                where: {
                  status: { in: [TicketStatus.OPEN, TicketStatus.IN_PROGRESS] },
                },
              },
              manifests: {
                where: { returnedAt: null },
              },
            },
          },
        },
        orderBy: [{ status: 'desc' }, { name: 'asc' }],
      }),
      currentUser?.role === Role.PIC
        ? this.prisma.ticket.findMany({
            where: {
              picId: currentUser.id,
              status: TicketStatus.IN_PROGRESS,
              siteId: { not: null },
            },
            select: { siteId: true },
          })
        : Promise.resolve([]),
    ]);

    const allowedPicSiteSet = new Set(
      activePicSiteIds.map((t) => t.siteId).filter(Boolean) as string[],
    );
    const isAdmin =
      currentUser?.role === Role.ADMIN ||
      currentUser?.role === Role.SUPER_ADMIN;

    return sites.map((site) => {
      const canReveal =
        isAdmin ||
        currentUser?.role === Role.PIC ||
        allowedPicSiteSet.has(site.id);
      return {
        ...this.enrichSite(site, canReveal),
        activeTicketCount: site._count.tickets,
        activeManifestCount: site._count.manifests,
      };
    });
  }

  async getSitesSummary() {
    const [total, normalCount, needsAttentionCount] = await Promise.all([
      this.prisma.videotronSite.count(),
      this.prisma.videotronSite.count({ where: { status: SiteStatus.NORMAL } }),
      this.prisma.videotronSite.count({
        where: { status: SiteStatus.NEEDS_ATTENTION },
      }),
    ]);

    return {
      total,
      normalCount,
      needsAttentionCount,
    };
  }

  async getSiteProjectManifest(siteId: string) {
    const manifests = await this.prisma.projectManifest.findMany({
      where: { siteId, returnedAt: null },
      include: {
        unit: {
          select: {
            id: true,
            barcodeUid: true,
            serialNumber: true,
            name: true,
            unitType: true,
            branch: true,
            capacity: true,
            status: true,
            parentHardcaseId: true,
          },
        },
        scannedBy: {
          select: { id: true, name: true, username: true },
        },
        ticket: {
          select: { id: true, title: true, status: true },
        },
      },
      orderBy: [{ checkoutAt: 'desc' }],
    });

    const sourceBranches = Array.from(
      new Set(manifests.map((m) => m.sourceBranch)),
    );

    const cabinetsByHardcase = new Map<string, typeof manifests>();
    for (const m of manifests) {
      if (m.unit.parentHardcaseId) {
        const list = cabinetsByHardcase.get(m.unit.parentHardcaseId) ?? [];
        list.push(m);
        cabinetsByHardcase.set(m.unit.parentHardcaseId, list);
      }
    }

    const deployedUnitIds = new Set(manifests.map((m) => m.unitId));

    const hardcases = manifests
      .filter((m) => m.unit.unitType === 'HARDCASE')
      .map((m) => ({
        ...m,
        packedCabinets: cabinetsByHardcase.get(m.unitId) ?? [],
      }));

    const standaloneUnits = manifests.filter(
      (m) =>
        m.unit.unitType !== 'HARDCASE' &&
        (!m.unit.parentHardcaseId || !deployedUnitIds.has(m.unit.parentHardcaseId)),
    );

    return {
      totalUnits: manifests.length,
      sourceBranches,
      hardcases,
      standaloneUnits,
      items: manifests,
    };
  }

  async findOneSite(id: string, currentUser?: AuthenticatedUser) {
    const site = await this.prisma.videotronSite.findUnique({
      where: { id },
      include: {
        verifiedBy: {
          select: { id: true, name: true, username: true, role: true },
        },
        tickets: {
          include: {
            pic: { select: { id: true, name: true, username: true, role: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });

    if (!site) {
      throw new NotFoundException(
        `Titik videotron dengan ID "${id}" tidak ditemukan.`,
      );
    }

    const isAdmin =
      currentUser?.role === Role.ADMIN ||
      currentUser?.role === Role.SUPER_ADMIN;
    const hasActiveTicketForSite =
      currentUser?.role === Role.PIC &&
      site.tickets.some(
        (t) =>
          t.picId === currentUser.id && t.status === TicketStatus.IN_PROGRESS,
      );

    const [liveHeartbeat, projectManifest] = await Promise.all([
      this.redisService.getJson<Record<string, unknown>>(
        `noc:site:${site.id}:heartbeat`,
      ),
      this.getSiteProjectManifest(site.id),
    ]);

    return {
      ...this.enrichSite(
        site,
        Boolean(isAdmin || currentUser?.role === Role.PIC || hasActiveTicketForSite),
      ),
      liveHeartbeat,
      projectManifest,
    };
  }

  private assertPicFieldOnly(currentUser?: AuthenticatedUser) {
    if (
      !currentUser ||
      (currentUser.role !== Role.PIC && currentUser.role !== Role.SUPER_ADMIN)
    ) {
      throw new ForbiddenException(
        'Form pengisian titik & konfigurasi CCTV NOC hanya dapat diisi oleh PIC atau Super Admin. Sisi Admin hanya melakukan verifikasi.',
      );
    }
  }

  async createSite(
    dto: CreateVideotronSiteDto,
    currentUser?: AuthenticatedUser,
  ) {
    this.assertPicFieldOnly(currentUser);
    const safeCctvUrl = assertSafeRtspUrl(dto.cctvUrl);
    const encryptedRustdesk = this.encryptRustdeskId(dto.rustdeskId);
    const encryptedPassword = this.encryptRustdeskId(dto.rustdeskPassword);

    const created = await this.prisma.videotronSite.create({
      data: {
        name: dto.name.trim(),
        location: dto.location.trim(),
        latitude: dto.latitude,
        longitude: dto.longitude,
        status: dto.status ?? SiteStatus.NORMAL,
        cctvUrl: safeCctvUrl,
        rustdeskId: encryptedRustdesk,
        rustdeskPassword: encryptedPassword,
        lastPingAt: null,
      },
    });

    const isAdminOrPic =
      currentUser?.role === Role.ADMIN ||
      currentUser?.role === Role.SUPER_ADMIN ||
      currentUser?.role === Role.PIC;
    const enriched = this.enrichSite(created, isAdminOrPic);
    this.eventsGateway.emitDataChanged({
      entity: 'noc',
      action: 'createSite',
      id: enriched.id,
    });
    return enriched;
  }

  async updateSite(
    id: string,
    dto: UpdateVideotronSiteDto,
    currentUser?: AuthenticatedUser,
  ) {
    this.assertPicFieldOnly(currentUser);
    const existing = await this.prisma.videotronSite.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(
        `Titik videotron dengan ID "${id}" tidak ditemukan.`,
      );
    }

    const updated = await this.prisma.videotronSite.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.location !== undefined
          ? { location: dto.location.trim() }
          : {}),
        ...(dto.latitude !== undefined ? { latitude: dto.latitude } : {}),
        ...(dto.longitude !== undefined ? { longitude: dto.longitude } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.cctvUrl !== undefined
          ? { cctvUrl: assertSafeRtspUrl(dto.cctvUrl) }
          : {}),
        ...(dto.rustdeskId !== undefined
          ? { rustdeskId: this.encryptRustdeskId(dto.rustdeskId) }
          : {}),
        ...(dto.rustdeskPassword !== undefined
          ? { rustdeskPassword: this.encryptRustdeskId(dto.rustdeskPassword) }
          : {}),
        verificationStatus: VerificationStatus.PENDING,
        verifiedById: null,
        verifiedAt: null,
      },
    });

    const enriched = this.enrichSite(updated);

    if (dto.status && dto.status !== existing.status) {
      this.eventsGateway.emitNotification({
        event: 'site.statusChanged',
        title: `Status NOC Berubah: ${updated.name}`,
        message: `Titik "${updated.name}" berubah status dari ${existing.status} menjadi ${updated.status}.`,
        targetRoles: [Role.ADMIN, Role.PIC],
        data: enriched,
      });
    } else {
      this.eventsGateway.emitDataChanged({
        entity: 'noc',
        action: 'updateSite',
        id: enriched.id,
      });
    }

    return enriched;
  }

  async updateSiteCctv(
    id: string,
    dto: UpdateSiteCctvDto,
    currentUser?: AuthenticatedUser,
  ) {
    this.assertPicFieldOnly(currentUser);
    const existing = await this.prisma.videotronSite.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(
        `Titik videotron dengan ID "${id}" tidak ditemukan.`,
      );
    }

    const safeCctvUrl = assertSafeRtspUrl(dto.cctvUrl);
    await this.prisma.videotronSite.update({
      where: { id },
      data: {
        cctvUrl: safeCctvUrl,
        verificationStatus: VerificationStatus.PENDING,
        verifiedById: null,
        verifiedAt: null,
      },
    });

    this.eventsGateway.emitDataChanged({
      entity: 'noc',
      action: 'updateSiteCctv',
      id,
    });

    return this.findOneSite(id, currentUser);
  }

  async verifySite(
    id: string,
    dto: VerifySiteDto,
    currentUser: AuthenticatedUser,
  ) {
    if (
      currentUser.role !== Role.ADMIN &&
      currentUser.role !== Role.SUPER_ADMIN
    ) {
      throw new ForbiddenException(
        'Hanya Admin atau Super Admin yang dapat memverifikasi kegiatan NOC PIC.',
      );
    }

    const existing = await this.prisma.videotronSite.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(
        `Titik videotron dengan ID "${id}" tidak ditemukan.`,
      );
    }

    const cleanNotes = dto.verificationNotes?.trim() || null;
    if (
      dto.verificationStatus === VerificationStatus.NEEDS_REVISION &&
      !cleanNotes
    ) {
      throw new BadRequestException(
        'Catatan verifikasi wajib diisi jika hasil NOC PIC dinilai Belum Sesuai.',
      );
    }

    await this.prisma.videotronSite.update({
      where: { id },
      data: {
        verificationStatus: dto.verificationStatus,
        verificationNotes: cleanNotes,
        verifiedById: currentUser.id,
        verifiedAt: new Date(),
      },
    });

    const refreshed = await this.findOneSite(id, currentUser);

    this.eventsGateway.emitNotification({
      event: 'site.verified',
      title:
        dto.verificationStatus === VerificationStatus.VERIFIED
          ? `Site NOC Terverifikasi Sesuai: ${existing.name}`
          : `Site NOC Perlu Revisi PIC: ${existing.name}`,
      message:
        dto.verificationStatus === VerificationStatus.VERIFIED
          ? `Admin (${currentUser.name}) memverifikasi konfigurasi titik "${existing.name}" sudah sesuai.`
          : `Admin (${currentUser.name}) menandai titik "${existing.name}" belum sesuai: ${cleanNotes}`,
      targetRoles: [Role.ADMIN, Role.PIC],
      data: refreshed,
    });

    return refreshed;
  }

  async removeSite(id: string, currentUser?: AuthenticatedUser) {
    this.assertPicFieldOnly(currentUser);
    const existing = await this.prisma.videotronSite.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(
        `Titik videotron dengan ID "${id}" tidak ditemukan.`,
      );
    }

    const activeManifestCount = await this.prisma.projectManifest.count({
      where: { siteId: id, returnedAt: null },
    });
    if (activeManifestCount > 0) {
      throw new BadRequestException(
        `Titik "${existing.name}" masih memiliki ${activeManifestCount} perangkat aktif terpasang (DEPLOYED). Proses Scan Kembali perangkat di gudang terlebih dahulu sebelum menghapus titik.`,
      );
    }

    const deleted = await this.prisma.videotronSite.delete({ where: { id } });
    this.eventsGateway.emitDataChanged({
      entity: 'noc',
      action: 'removeSite',
      id,
    });
    return deleted;
  }

  async recordHeartbeat(id: string, dto: SiteHeartbeatDto) {
    const existing = await this.prisma.videotronSite.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(
        `Titik videotron dengan ID "${id}" tidak ditemukan.`,
      );
    }

    const now = new Date();
    const nextStatus = dto.status ?? existing.status;
    const cleanRustdesk = dto.rustdeskId?.replace(/\s+/g, '').trim();

    const updated = await this.prisma.videotronSite.update({
      where: { id },
      data: {
        lastPingAt: now,
        status: nextStatus,
        ...(cleanRustdesk
          ? { rustdeskId: this.encryptRustdeskId(cleanRustdesk) }
          : {}),
      },
    });

    await this.redisService.setJson(
      `noc:site:${id}:heartbeat`,
      {
        siteId: id,
        status: nextStatus,
        lastPingAt: now.toISOString(),
        rustdeskRunning: dto.rustdeskRunning ?? null,
        agentNotes: dto.agentNotes ?? null,
      },
      120,
    );

    const enriched = this.enrichSite(updated);

    if (nextStatus !== existing.status) {
      this.eventsGateway.emitNotification({
        event: 'site.statusChanged',
        title:
          nextStatus === SiteStatus.NEEDS_ATTENTION
            ? `ALERT NOC: ${updated.name} Butuh Perhatian!`
            : `NOC Pulih: ${updated.name} Kembali Normal`,
        message:
          dto.agentNotes ??
          `Status titik "${updated.name}" berubah menjadi ${nextStatus}.`,
        targetRoles: [Role.ADMIN, Role.PIC],
        data: enriched,
      });
    } else {
      this.eventsGateway.emitDataChanged({
        entity: 'noc',
        action: 'heartbeat',
        id: enriched.id,
      });
    }

    return enriched;
  }

  verifyMediaMtxStreamAccess(dto: MediaMtxAuthDto, authHeader?: string) {
    let token = dto.token?.trim() || dto.password?.trim() || '';
    if (!token && authHeader?.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    }
    if (!token && dto.query) {
      const params = new URLSearchParams(dto.query);
      token = params.get('token')?.trim() ?? '';
    }

    if (!token) {
      throw new UnauthorizedException(
        'Akses stream MediaMTX ditolak: token autentikasi tidak ditemukan.',
      );
    }

    try {
      const secret =
        this.configService.get<string>('JWT_SECRET') ??
        'visitiga-media-jwt-secret-key-prd-v1-1-2026';
      const payload = this.jwtService.verify<JwtPayload>(token, { secret });
      const allowedRoles: string[] = [
        Role.ADMIN,
        Role.SUPER_ADMIN,
        Role.PIC,
      ];
      if (!payload?.sub || !allowedRoles.includes(payload.role)) {
        throw new UnauthorizedException(
          'Akses stream MediaMTX ditolak: role tidak memiliki izin.',
        );
      }
      return {
        authorized: true,
        userId: payload.sub,
        role: payload.role,
      };
    } catch {
      throw new UnauthorizedException(
        'Akses stream MediaMTX ditolak: token tidak valid atau kedaluwarsa.',
      );
    }
  }
}

@Controller('noc/sites')
export class NocController {
  constructor(private readonly nocService: NocService) { }

  @Get()
  @Roles(Role.ADMIN, Role.PIC, Role.GUDANG)
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') status?: SiteStatus,
  ) {
    const validStatus =
      status && Object.values(SiteStatus).includes(status) ? status : undefined;
    return this.nocService.findAllSites(validStatus, user);
  }

  @Get('summary')
  @Roles(Role.ADMIN, Role.PIC)
  getSummary() {
    return this.nocService.getSitesSummary();
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.PIC, Role.GUDANG)
  findOne(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.nocService.findOneSite(id, user);
  }

  @Get(':id/manifest')
  @Roles(Role.ADMIN, Role.PIC, Role.GUDANG)
  findManifest(@Param('id') id: string) {
    return this.nocService.getSiteProjectManifest(id);
  }

  @Public()
  @Post('mediamtx/auth')
  @HttpCode(HttpStatus.OK)
  verifyMediaMtxAuth(
    @Body() dto: MediaMtxAuthDto,
    @Headers('authorization') authHeader?: string,
  ) {
    return this.nocService.verifyMediaMtxStreamAccess(dto, authHeader);
  }

  @Post()
  @Roles(Role.PIC, Role.SUPER_ADMIN)
  create(
    @Body() dto: CreateVideotronSiteDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.nocService.createSite(dto, user);
  }

  @Patch(':id')
  @Roles(Role.PIC, Role.SUPER_ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateVideotronSiteDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.nocService.updateSite(id, dto, user);
  }

  @Patch(':id/cctv')
  @Roles(Role.PIC, Role.SUPER_ADMIN)
  updateCctvPath(
    @Param('id') id: string,
    @Body() dto: UpdateSiteCctvDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.nocService.updateSiteCctv(id, dto, user);
  }

  @Patch(':id/verify')
  @Roles(Role.ADMIN)
  verifySite(
    @Param('id') id: string,
    @Body() dto: VerifySiteDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.nocService.verifySite(id, dto, user);
  }

  @Delete(':id')
  @Roles(Role.PIC, Role.SUPER_ADMIN)
  remove(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.nocService.removeSite(id, user);
  }

  @Get(':id/agent-config')
  @Roles(Role.PIC, Role.SUPER_ADMIN)
  getAgentConfig(@Param('id') id: string) {
    return this.nocService.getSiteAgentConfig(id);
  }

  @Public()
  @Post(':id/heartbeat')
  @HttpCode(HttpStatus.OK)
  heartbeat(
    @Param('id') id: string,
    @Body() dto: SiteHeartbeatDto,
    @Headers('x-noc-agent-key') agentKey: string | undefined,
    @Headers('authorization') authHeader: string | undefined,
    @Req() req: Request,
  ) {
    const cookieToken = req.cookies?.[ACCESS_TOKEN_COOKIE_NAME] as
      | string
      | undefined;
    this.nocService.assertHeartbeatAuthorized(
      id,
      agentKey,
      authHeader,
      cookieToken,
    );
    return this.nocService.recordHeartbeat(id, dto);
  }
}

@Module({
  imports: [JwtModule.register({})],
  controllers: [NocController],
  providers: [NocService],
  exports: [NocService],
})
export class NocModule { }
