import {
  Global,
  Injectable,
  Logger,
  Module,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { RedisService } from '../redis/redis.module';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function maskEmailAddress(email: string): string {
  const [localPart, domain] = email.split('@');
  if (!localPart || !domain) return '***';
  const visible =
    localPart.length <= 2 ? localPart.slice(0, 1) : localPart.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(3, localPart.length - visible.length))}@${domain}`;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;
  private readonly isSmtpConfigured: boolean;
  private readonly fromAddress: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
  ) {
    const host = this.configService.get<string>('SMTP_HOST')?.trim();
    const port = Number(this.configService.get<string>('SMTP_PORT') ?? 587);
    const secure =
      this.configService.get<string>('SMTP_SECURE')?.toLowerCase() === 'true';
    const user = this.configService.get<string>('SMTP_USER')?.trim();
    const rawPass = this.configService.get<string>('SMTP_PASS')?.trim();
    const pass =
      rawPass && host?.toLowerCase().includes('gmail')
        ? rawPass.replace(/\s+/g, '')
        : rawPass;

    const configuredFrom = this.configService.get<string>('SMTP_FROM')?.trim();
    const isPlaceholderFrom =
      !configuredFrom || configuredFrom.includes('no-reply@visitigamedia.com');

    this.fromAddress =
      user && isPlaceholderFrom
        ? `VISITIGA MEDIA Security <${user}>`
        : configuredFrom || 'VISITIGA MEDIA Security <no-reply@visitigamedia.com>';

    if (host && user && pass) {
      this.isSmtpConfigured = true;
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
      });
    } else {
      this.isSmtpConfigured = false;
      this.transporter = nodemailer.createTransport({
        jsonTransport: true,
      });
    }
  }

  async sendTwoFactorOtpEmail(params: {
    userId: string;
    toEmail: string;
    userName: string;
    otpCode: string;
    expiresInMinutes: number;
  }): Promise<void> {
    const subject = `[VISITIGA MEDIA] Kode Verifikasi Login 2FA: ${params.otpCode}`;
    const text = [
      `Halo ${params.userName},`,
      '',
      `Kode OTP Two-Factor Authentication (2FA) Anda untuk masuk ke Sistem VISITIGA MEDIA adalah: ${params.otpCode}`,
      `Kode ini berlaku selama ${params.expiresInMinutes} menit dan hanya dapat digunakan satu kali.`,
      '',
      'Jika Anda tidak merasa melakukan percobaan login, segera hubungi Super Administrator untuk mengamankan akun Anda.',
    ].join('\n');

    const safeUserName = escapeHtml(params.userName);
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
        <h2 style="margin-top: 0; color: #111827;">VISITIGA MEDIA — Verifikasi Keamanan 2FA</h2>
        <p style="color: #374151;">Halo <strong>${safeUserName}</strong>,</p>
        <p style="color: #374151;">Gunakan kode OTP 6 digit berikut untuk menyelesaikan proses login Anda:</p>
        <div style="margin: 20px 0; padding: 16px; background: #eff6ff; border: 1px dashed #2563eb; border-radius: 8px; text-align: center;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #1d4ed8;">${params.otpCode}</span>
        </div>
        <p style="font-size: 13px; color: #6b7280;">Kode berlaku selama <strong>${params.expiresInMinutes} menit</strong> dan bersifat rahasia (sekali pakai).</p>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: this.fromAddress,
        to: params.toEmail,
        subject,
        text,
        html,
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `Gagal mengirim email OTP ke ${params.toEmail} via ${this.fromAddress}: ${detail}`,
      );
      throw new ServiceUnavailableException(
        'Gagal mengirim email OTP melalui server SMTP. Periksa konfigurasi SMTP_HOST, SMTP_USER, dan SMTP_PASS.',
      );
    }

    const isProd =
      this.configService.get<string>('NODE_ENV')?.toLowerCase() ===
      'production';

    if (!this.isSmtpConfigured && !isProd) {
      this.logger.log(
        `[DEV EMAIL OTP] Tujuan: ${params.toEmail} | Kode 2FA: ${params.otpCode}`,
      );
      await this.redisService.set(
        `dev:otp:${params.userId}`,
        params.otpCode,
        params.expiresInMinutes * 60,
      );
    }
  }
}

@Global()
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
