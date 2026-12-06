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

function parseSenderIdentity(
  fromAddress: string,
  fallbackEmail?: string,
): { name: string; email: string } {
  const match = fromAddress.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (match) {
    return {
      name: match[1].replace(/^"|"$/g, '').trim() || 'VISITIGA MEDIA Security',
      email: match[2].trim(),
    };
  }
  const trimmed = fromAddress.trim();
  return {
    name: 'VISITIGA MEDIA Security',
    email: trimmed.includes('@')
      ? trimmed
      : fallbackEmail || 'no-reply@visitigamedia.com',
  };
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;
  private readonly isSmtpConfigured: boolean;
  private readonly fromAddress: string;
  private readonly smtpUser?: string;
  private readonly emailWebhookUrl?: string;
  private readonly emailWebhookSecret?: string;
  private readonly brevoApiKey?: string;
  private readonly resendApiKey?: string;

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

    this.smtpUser = user;
    this.emailWebhookUrl =
      (
        this.configService.get<string>('EMAIL_WEBHOOK_URL') ??
        process.env.EMAIL_WEBHOOK_URL
      )?.trim() || undefined;
    this.emailWebhookSecret =
      (
        this.configService.get<string>('EMAIL_WEBHOOK_SECRET') ??
        process.env.EMAIL_WEBHOOK_SECRET
      )?.trim() || undefined;
    this.brevoApiKey =
      (
        this.configService.get<string>('BREVO_API_KEY') ??
        process.env.BREVO_API_KEY
      )?.trim() || undefined;
    this.resendApiKey =
      (
        this.configService.get<string>('RESEND_API_KEY') ??
        process.env.RESEND_API_KEY
      )?.trim() || undefined;

    const configuredFrom = this.configService.get<string>('SMTP_FROM')?.trim();
    const isPlaceholderFrom =
      !configuredFrom || configuredFrom.includes('no-reply@visitigamedia.com');

    this.fromAddress =
      user && isPlaceholderFrom
        ? `Portal Visi Tiga Media <${user}>`
        : configuredFrom || 'Portal Visi Tiga Media <no-reply@visitigamedia.com>';

    if (host && user && pass) {
      this.isSmtpConfigured = true;
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000,
      });
    } else {
      this.isSmtpConfigured = Boolean(
        this.emailWebhookUrl || this.brevoApiKey || this.resendApiKey,
      );
      this.transporter = nodemailer.createTransport({
        jsonTransport: true,
      });
    }

    const activeMode = this.emailWebhookUrl
      ? 'EMAIL_WEBHOOK'
      : this.brevoApiKey
        ? 'BREVO_HTTP'
        : this.resendApiKey
          ? 'RESEND_HTTP'
          : host && user && pass
            ? 'SMTP'
            : 'DEV_JSON';
    this.logger.log(
      `Mail transport initialized: mode=${activeMode}, webhookLen=${this.emailWebhookUrl?.length ?? 0}, secretLen=${this.emailWebhookSecret?.length ?? 0}`,
    );
  }

  private async sendViaEmailWebhook(params: {
    toEmail: string;
    subject: string;
    text: string;
    html: string;
  }) {
    const sender = parseSenderIdentity(this.fromAddress, this.smtpUser);
    const res = await fetch(this.emailWebhookUrl!, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      redirect: 'follow',
      body: JSON.stringify({
        secret: this.emailWebhookSecret ?? '',
        to: params.toEmail,
        subject: params.subject,
        text: params.text,
        html: params.html,
        fromName: sender.name,
      }),
      signal: AbortSignal.timeout(12000),
    });

    const contentType = res.headers.get('content-type') ?? '';
    const bodyText = await res.text().catch(() => '');
    if (!res.ok) {
      throw new Error(
        `Email webhook HTTP ${res.status}: ${bodyText.slice(0, 300)}`,
      );
    }
    if (contentType.includes('text/html') || bodyText.trim().startsWith('<')) {
      throw new Error(
        'Email webhook mengembalikan halaman HTML/login — pastikan akses Web App Apps Script diset "Anyone".',
      );
    }
    if (!bodyText.trim()) {
      throw new Error('Email webhook mengembalikan respons kosong.');
    }
    let parsed: { ok?: boolean; error?: string };
    try {
      parsed = JSON.parse(bodyText) as { ok?: boolean; error?: string };
    } catch {
      throw new Error(
        `Email webhook tidak mengembalikan JSON valid (${contentType}): ${bodyText.slice(0, 200)}`,
      );
    }
    if (parsed.ok !== true) {
      throw new Error(
        `Email webhook error: ${parsed.error ?? 'rejected'}`,
      );
    }
    this.logger.log(
      `Email webhook delivered OTP to ${params.toEmail} (status=${res.status})`,
    );
  }

  private async sendViaBrevoHttp(params: {
    toEmail: string;
    userName: string;
    subject: string;
    text: string;
    html: string;
  }) {
    const sender = parseSenderIdentity(this.fromAddress, this.smtpUser);
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': this.brevoApiKey!,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender,
        to: [{ email: params.toEmail, name: params.userName }],
        subject: params.subject,
        htmlContent: params.html,
        textContent: params.text,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Brevo API HTTP ${res.status}: ${errText.slice(0, 300)}`);
    }
  }

  private async sendViaResendHttp(params: {
    toEmail: string;
    subject: string;
    text: string;
    html: string;
  }) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.resendApiKey!}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.fromAddress,
        to: [params.toEmail],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Resend API HTTP ${res.status}: ${errText.slice(0, 300)}`);
    }
  }

  async sendTwoFactorOtpEmail(params: {
    userId: string;
    toEmail: string;
    userName: string;
    otpCode: string;
    expiresInMinutes: number;
  }): Promise<void> {
    const timeLabel = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
    const subject = `Konfirmasi Masuk Portal Visi Tiga Media (${timeLabel} WIB)`;
    const text = [
      `Halo ${params.userName},`,
      '',
      'Permintaan akses masuk ke Portal Operasional PT Visi Tiga Media telah diterima untuk akun Anda.',
      '',
      `Kode konfirmasi satu kali (berlaku ${params.expiresInMinutes} menit): ${params.otpCode}`,
      '',
      'Masukkan 6 digit angka di atas pada halaman verifikasi login yang sedang Anda buka.',
      'Jika Anda tidak meminta akses ini, abaikan pesan ini dan segera hubungi Super Administrator.',
      '',
      'Salam,',
      'Tim Operasional PT Visi Tiga Media',
    ].join('\n');

    const safeUserName = escapeHtml(params.userName);
    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; color: #1f2937; background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 10px; line-height: 1.6;">
        <p style="margin: 0 0 12px 0; font-size: 16px; font-weight: 700; color: #111827;">Portal Operasional PT Visi Tiga Media</p>
        <p style="margin: 0 0 14px 0; font-size: 14px;">Halo <strong>${safeUserName}</strong>,</p>
        <p style="margin: 0 0 16px 0; font-size: 14px;">Kami menerima permintaan masuk ke akun portal Anda pada pukul ${escapeHtml(timeLabel)} WIB. Silakan masukkan 6 digit angka konfirmasi berikut pada halaman verifikasi yang sedang aktif:</p>
        <div style="margin: 18px 0; padding: 14px 18px; background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; text-align: center;">
          <span style="font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 24px; font-weight: 700; letter-spacing: 5px; color: #0f172a;">${params.otpCode}</span>
        </div>
        <p style="margin: 0 0 12px 0; font-size: 13px; color: #4b5563;">Kode ini hanya dapat digunakan satu kali dan berlaku selama <strong>${params.expiresInMinutes} menit</strong>.</p>
        <p style="margin: 0; font-size: 12px; color: #6b7280; border-top: 1px solid #f1f5f9; padding-top: 12px;">Jika Anda tidak merasa melakukan permintaan login ini, abaikan pesan ini dan informasikan ke Super Administrator. Email ini dikirim otomatis oleh sistem internal PT Visi Tiga Media.</p>
      </div>
    `;

    try {
      if (this.emailWebhookUrl) {
        await this.sendViaEmailWebhook({
          toEmail: params.toEmail,
          subject,
          text,
          html,
        });
      } else if (this.brevoApiKey) {
        await this.sendViaBrevoHttp({
          toEmail: params.toEmail,
          userName: params.userName,
          subject,
          text,
          html,
        });
      } else if (this.resendApiKey) {
        await this.sendViaResendHttp({
          toEmail: params.toEmail,
          subject,
          text,
          html,
        });
      } else {
        await this.transporter.sendMail({
          from: this.fromAddress,
          to: params.toEmail,
          subject,
          text,
          html,
        });
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `Gagal mengirim email OTP ke ${params.toEmail} via ${this.fromAddress}: ${detail}`,
      );
      throw new ServiceUnavailableException(
        'Gagal mengirim email OTP melalui server email/SMTP. Periksa konfigurasi BREVO_API_KEY, RESEND_API_KEY, atau SMTP.',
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
