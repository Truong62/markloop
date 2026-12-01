import { Injectable } from '@nestjs/common';
import { randomBytes, randomInt } from 'crypto';
import { addMilliseconds, subMilliseconds } from 'date-fns';
import type { VerificationCodeType } from 'generated/prisma/client';
import ms, { type StringValue } from 'ms';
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

@Injectable()
export class OtpService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly emailService: EmailService,
  ) {}

  async issue(args: { email: string; type: VerificationCodeType }): Promise<OtpRequiredResponseType> {
    const policy = OTP_POLICIES[args.type];
    const windowStart = subMilliseconds(new Date(), policy.windowMs);
    const [recentCount, latest] = await Promise.all([
      this.authRepository.countVerificationCodesSince(args.email, args.type, windowStart),
      this.authRepository.findLatestVerificationCode(args.email, args.type),
    ]);

    if (recentCount >= policy.maxSendsPerWindow) throw OtpRateLimitedException;
    if (latest && latest.createdAt > subMilliseconds(new Date(), policy.resendCooldownMs)) {
      throw OtpResendCooldownException;
    }

    const expiresInMs = ms(envConfig.OTP_EXPIRES_IN as StringValue);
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

    const isProduction = envConfig.NODE_ENV === 'production';
    if (!isProduction) {
      console.log(`[OTP] ${args.type} code for ${args.email}: ${code}`);
    }

    const { error } = await this.emailService.sendOTP({
      code,
      email: args.email,
      expiryTime: `${Math.round(expiresInMs / 60_000)} phút`,
    });
    if (error) {
      if (isProduction) throw OtpSendFailedException;
      console.error(`[OTP] Failed to send code to ${args.email} (non-production, continuing):`, error);
    }

    return {
      status: 'require_otp',
      otpType: args.type,
      otpToken: token,
      maskedIdentifier: this.maskEmail(args.email),
      expiresIn: Math.round(expiresInMs / 1000),
    };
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
    return { expiresIn: Math.round(PASSWORD_RESET_TOKEN_EXPIRES_MS / 1000) };
  }

  async resend(otpToken: string): Promise<OtpRequiredResponseType> {
    const found = await this.authRepository.findVerificationCodeByToken(otpToken);
    if (!found || found.verifiedAt) throw InvalidOtpTokenException;
    return this.issue({ email: found.email, type: found.type });
  }

  private generateCode(): string {
    return randomInt(100000, 999999).toString();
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
