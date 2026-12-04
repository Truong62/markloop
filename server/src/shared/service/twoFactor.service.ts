import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import * as OTPAuth from 'otpauth';

const RECOVERY_CODE_COUNT = 10;
const RECOVERY_CODE_BYTES = 5;
const RECOVERY_CODE_GROUP_LENGTH = 5;
const TOTP_ISSUER = 'Markloop';
const TOTP_ALGORITHM = 'SHA1';
const TOTP_DIGITS = 6;
const TOTP_PERIOD_SECONDS = 30;
const TOTP_VALIDATION_WINDOW = 1;

@Injectable()
export class TwoFactorAuthService {
  private createTOTP(email: string, secret?: string): OTPAuth.TOTP {
    return new OTPAuth.TOTP({
      issuer: TOTP_ISSUER,
      label: email,
      algorithm: TOTP_ALGORITHM,
      digits: TOTP_DIGITS,
      period: TOTP_PERIOD_SECONDS,
      secret: secret ?? new OTPAuth.Secret(),
    });
  }

  // Single-use backup codes shown once at enrollment. We store only sha256 hashes; the plaintext is
  // returned to the caller a single time. High entropy (40 bits) + single-use makes sha256 (no salt) sufficient.
  generateRecoveryCodes(): { plain: string[]; hashes: string[] } {
    const plain = Array.from({ length: RECOVERY_CODE_COUNT }, () => {
      const hex = randomBytes(RECOVERY_CODE_BYTES).toString('hex');
      return `${hex.slice(0, RECOVERY_CODE_GROUP_LENGTH)}-${hex.slice(RECOVERY_CODE_GROUP_LENGTH)}`;
    });
    return { plain, hashes: plain.map((code) => this.hashRecoveryCode(code)) };
  }

  // Normalize before hashing so users can type codes with/without the dash and in any case.
  hashRecoveryCode(code: string): string {
    const normalized = code.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    return createHash('sha256').update(normalized).digest('hex');
  }

  generateTOTP(email: string): { secret: string; uri: string } {
    const totp = this.createTOTP(email);
    return {
      secret: totp.secret.base32,
      uri: totp.toString(),
    };
  }

  verifyTOTP({ email, token, secret }: { email: string; token: string; secret: string }): boolean {
    const totp = this.createTOTP(email, secret);
    return totp.validate({ token, window: TOTP_VALIDATION_WINDOW }) !== null;
  }
}
