import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';
import envConfig from '../config';

// Escape values interpolated into email HTML so admin/user-supplied text can't break the markup or inject tags.
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private resend = new Resend(envConfig.RESEND_API_KEY);
  // Resend keys start with `re_`; anything else means email isn't configured (local dev).
  private readonly isEmailConfigured = envConfig.RESEND_API_KEY.startsWith('re_');

  async sendOTP(data: { email: string; code: string; expiryTime?: string }) {
    if (!this.isEmailConfigured) {
      this.logger.warn(`[DEV] RESEND_API_KEY not set — OTP for ${data.email}: ${data.code}`);
      return { data: null, error: null };
    }

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: auto;">
        <h2>Mã xác thực</h2>
        <p>Mã OTP của bạn:</p>
        <p style="font-size: 32px; letter-spacing: 4px; font-weight: bold;">${data.code}</p>
        <p>Mã hết hạn sau ${data.expiryTime ?? '5 phút'}.</p>
      </div>
    `;
    return this.resend.emails.send({
      from: envConfig.RESEND_FROM_EMAIL,
      to: data.email,
      subject: 'OTP',
      html,
    });
  }

  async sendMentionNotification(data: {
    email: string;
    actorName: string;
    projectName: string;
    projectSlug: string;
    snippet: string;
  }) {
    if (!this.isEmailConfigured) {
      this.logger.warn(
        `[DEV] mention email skipped for ${data.email} (${data.actorName} @ ${data.projectName})`,
      );
      return { data: null, error: null };
    }

    const link = `${envConfig.FRONTEND_URL}/p/${encodeURIComponent(data.projectSlug)}`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: auto;">
        <h2>Bạn được nhắc đến</h2>
        <p><strong>${escapeHtml(data.actorName)}</strong> đã nhắc đến bạn trong <strong>${escapeHtml(data.projectName)}</strong>.</p>
        ${data.snippet ? `<blockquote style="border-left:3px solid #ddd;padding-left:12px;color:#555;">${escapeHtml(data.snippet)}</blockquote>` : ''}
        <p><a href="${link}" style="display:inline-block;margin-top:8px;padding:10px 16px;background:#4f46e5;color:#fff;border-radius:6px;text-decoration:none;">Xem feedback</a></p>
      </div>
    `;
    return this.resend.emails.send({
      from: envConfig.RESEND_FROM_EMAIL,
      to: data.email,
      subject: `${data.actorName} đã nhắc đến bạn trong ${data.projectName}`,
      html,
    });
  }

  async sendPromoCode(data: { email: string; code: string; title: string; message: string }) {
    if (!this.isEmailConfigured) {
      this.logger.warn(`[DEV] promo email skipped for ${data.email} — code: ${data.code}`);
      return { data: null, error: null };
    }

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: auto;">
        <h2>${escapeHtml(data.title)}</h2>
        <p>${escapeHtml(data.message)}</p>
        <p style="font-size: 24px; letter-spacing: 2px; font-weight: bold; background:#f4f4f5; padding:12px 16px; border-radius:6px; text-align:center;">${escapeHtml(data.code)}</p>
        <p>Nhập mã này ở bước thanh toán để áp dụng ưu đãi.</p>
      </div>
    `;
    return this.resend.emails.send({
      from: envConfig.RESEND_FROM_EMAIL,
      to: data.email,
      subject: data.title,
      html,
    });
  }
}
