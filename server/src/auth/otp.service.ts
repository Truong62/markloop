import { Injectable, Logger } from '@nestjs/common';
import { randomBytes, randomInt } from 'crypto';
import { addMilliseconds, subMilliseconds } from 'date-fns';
import type { VerificationCodeType } from 'generated/prisma/client';
import ms from 'ms';
import envConfig from 'src/shared/config';
import { OTP_POLICIES, PASSWORD_RESET_TOKEN_EXPIRES_MS } from 'src/shared/constants/auth.constants';
import { EmailService } from 'src/shared/service/email.service';
import {
  ExpiredOTPException,
  InvalidOTPException,
  InvalidOtpTokenException,
  OtpRateLimitedException,
  OtpResendCooldownException,
  OtpSendFailedException,
  TooManyOtpAttemptsException,
} from './auth.error';
import type { OtpRequiredResponseType } from './auth.model';
import { AuthRepository } from './auth.repo';

const OTP_CODE_MIN = 100000;
const OTP_CODE_MAX_EXCLUSIVE = 999999;
const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60_000;

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    private readonly authRepository: AuthRepository,
    private readonly emailService: EmailService,
  ) {}

  async issue(args: { email: string; type: VerificationCodeType }): Promise<OtpRequiredResponseType> {
    await this.assertSendAllowed(args.email, args.type);

    const expiresInMs = ms(envConfig.OTP_EXPIRES_IN);
    const code = this.generateCode();
    const token = this.generateToken();

    await this.authRepository.consumeActiveVerificationCodes(args.email, args.type);
    await this.authRepository.createVerificationCode({
      email: args.email,
      code,
      token,
      type: args.type,
      expiresAt: addMilliseconds(new Date(), expiresInMs),
    });

    await this.sendCodeEmail({ email: args.email, type: args.type, code, expiresInMs });

    return {
      status: 'require_otp',
      otpType: args.type,
      otpToken: token,
      maskedIdentifier: this.maskEmail(args.email),
      expiresIn: Math.round(expiresInMs / MS_PER_SECOND),
    };
  }

  private async assertSendAllowed(email: string, type: VerificationCodeType): Promise<void> {
    const policy = OTP_POLICIES[type];
    const windowStart = subMilliseconds(new Date(), policy.windowMs);
    const [recentCount, latestCode] = await Promise.all([
      this.authRepository.countVerificationCodesSince(email, type, windowStart),
      this.authRepository.findLatestVerificationCode(email, type),
    ]);

    if (recentCount >= policy.maxSendsPerWindow) throw OtpRateLimitedException;
    if (latestCode && latestCode.createdAt > subMilliseconds(new Date(), policy.resendCooldownMs)) {
      throw OtpResendCooldownException;
    }
  }

  private async sendCodeEmail(args: {
    email: string;
    type: VerificationCodeType;
    code: string;
    expiresInMs: number;
  }): Promise<void> {
    const isProduction = envConfig.NODE_ENV === 'production';
    if (!isProduction) {
      this.logger.log(`[OTP] ${args.type} code for ${args.email}: ${args.code}`);
    }

    const { error } = await this.emailService.sendOTP({
      code: args.code,
      email: args.email,
      expiryTime: `${Math.round(args.expiresInMs / MS_PER_MINUTE)} phút`,
    });
    if (!error) return;
    if (isProduction) throw OtpSendFailedException;
    this.logger.error(
      `[OTP] Failed to send code to ${args.email} (non-production, continuing): ${JSON.stringify(error)}`,
    );
  }

  async verify(args: { otpToken: string; code: string; type: VerificationCodeType }) {
    const policy = OTP_POLICIES[args.type];
    const found = await this.authRepository.findVerificationCodeByToken(args.otpToken);
    if (!found || found.type !== args.type || found.consumedAt || found.verifiedAt) {
      throw InvalidOtpTokenException;
    }
    if (found.expiresAt < new Date()) throw ExpiredOTPException;
    if (found.attempts >= policy.maxAttempts) throw TooManyOtpAttemptsException;

    if (found.code !== args.code) {
      const { attempts } = await this.authRepository.incrementVerificationCodeAttempts(found.id);
      if (attempts >= policy.maxAttempts) throw TooManyOtpAttemptsException;
      throw InvalidOTPException;
    }

    return found;
  }

  async consume(id: string): Promise<void> {
    await this.authRepository.updateVerificationCode(id, { consumedAt: new Date() });
  }

  async markVerified(id: string): Promise<{ expiresIn: number }> {
    await this.authRepository.updateVerificationCode(id, {
      verifiedAt: new Date(),
      expiresAt: addMilliseconds(new Date(), PASSWORD_RESET_TOKEN_EXPIRES_MS),
    });
    return { expiresIn: Math.round(PASSWORD_RESET_TOKEN_EXPIRES_MS / MS_PER_SECOND) };
  }

  async resend(otpToken: string): Promise<OtpRequiredResponseType> {
    const found = await this.authRepository.findVerificationCodeByToken(otpToken);
    if (!found || found.verifiedAt) throw InvalidOtpTokenException;
    return this.issue({ email: found.email, type: found.type });
  }

  private generateCode(): string {
    return randomInt(OTP_CODE_MIN, OTP_CODE_MAX_EXCLUSIVE).toString();
  }

  private generateToken(): string {
    return randomBytes(32).toString('hex');
  }

  private maskEmail(email: string): string {
    const [local, domain] = email.split('@');
    if (!domain) return email;
    const visible = local.slice(0, Math.min(2, Math.max(1, local.length - 1)));
    return `${visible}${'*'.repeat(Math.max(local.length - visible.length, 3))}@${domain}`;
  }
}
