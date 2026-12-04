import { VerificationCodeType } from 'generated/prisma/client';

export const REQUEST_USER_KEY = 'user';

export const AuthType = {
  Bearer: 'Bearer',
  None: 'None',
} as const;
export type AuthType = (typeof AuthType)[keyof typeof AuthType];

export const ConditionGuard = {
  And: 'and',
  Or: 'or',
} as const;
export type ConditionGuard = (typeof ConditionGuard)[keyof typeof ConditionGuard];

interface OtpPolicy {
  windowMs: number;
  maxSendsPerWindow: number;
  maxAttempts: number;
  resendCooldownMs: number;
}

const DEFAULT_OTP_POLICY: OtpPolicy = {
  windowMs: 5 * 60 * 1000,
  maxSendsPerWindow: 3,
  maxAttempts: 5,
  resendCooldownMs: 60 * 1000,
};

export const OTP_POLICIES: Record<VerificationCodeType, OtpPolicy> = {
  [VerificationCodeType.REGISTER]: DEFAULT_OTP_POLICY,
  [VerificationCodeType.LOGIN]: DEFAULT_OTP_POLICY,
  [VerificationCodeType.FORGOT_PASSWORD]: DEFAULT_OTP_POLICY,
  [VerificationCodeType.DISABLE_2FA]: DEFAULT_OTP_POLICY,
};

export const PASSWORD_RESET_TOKEN_EXPIRES_MS = 10 * 60 * 1000;
