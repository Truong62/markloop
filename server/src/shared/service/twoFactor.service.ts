import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import * as OTPAuth from 'otpauth';

const RECOVERY_CODE_COUNT = 10;

@Injectable()
export class TwoFactorAuthService {
  private createTOTP(email: string, secret?: string): OTPAuth.TOTP {
    return new OTPAuth.TOTP({
      issuer: 'Markloop',
      label: email,
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: secret ?? new OTPAuth.Secret(),
    });
  }

  // Single-use backup codes shown once at enrollment. We store only sha256 hashes; the plaintext is
  // returned to the caller a single time. High entropy (40 bits) + single-use makes sha256 (no salt) sufficient.
  generateRecoveryCodes(): { plain: string[]; hashes: string[] } {
    const plain = Array.from({ length: RECOVERY_CODE_COUNT }, () => {
      const hex = randomBytes(5).toString('hex'); // 10 hex chars
      return `${hex.slice(0, 5)}-${hex.slice(5)}`;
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
    return totp.validate({ token, window: 1 }) !== null;
  }
}
