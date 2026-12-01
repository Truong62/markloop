import { VerificationCodeType } from 'generated/prisma/client';

export const REQUEST_USER_KEY = 'user';

export const AuthType = {
  Bearer: 'Bearer',
  None: 'None',
  ApiKey: 'ApiKey',
} as const;
export type AuthType = (typeof AuthType)[keyof typeof AuthType];

export const ConditionGuard = {
  And: 'and',
  Or: 'or',
} as const;
export type ConditionGuard = (typeof ConditionGuard)[keyof typeof ConditionGuard];

export { UserStatus, VerificationCodeType } from 'generated/prisma/client';

export interface OtpPolicy {
  windowMs: number;
  maxSendsPerWindow: number;
  maxAttempts: number;
  resendCooldownMs: number;
}

export const OTP_POLICIES: Record<VerificationCodeType, OtpPolicy> = {
  [VerificationCodeType.REGISTER]: {
    windowMs: 5 * 60 * 1000,
    maxSendsPerWindow: 3,
    maxAttempts: 5,
    resendCooldownMs: 60 * 1000,
  },
  [VerificationCodeType.LOGIN]: {
    windowMs: 5 * 60 * 1000,
    maxSendsPerWindow: 3,
    maxAttempts: 5,
    resendCooldownMs: 60 * 1000,
  },
  [VerificationCodeType.FORGOT_PASSWORD]: {
    windowMs: 5 * 60 * 1000,
    maxSendsPerWindow: 3,
    maxAttempts: 5,
    resendCooldownMs: 60 * 1000,
  },
  [VerificationCodeType.DISABLE_2FA]: {
    windowMs: 5 * 60 * 1000,
    maxSendsPerWindow: 3,
    maxAttempts: 5,
    resendCooldownMs: 60 * 1000,
  },
};

export const PASSWORD_RESET_TOKEN_EXPIRES_MS = 10 * 60 * 1000;
