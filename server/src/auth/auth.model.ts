import { VerificationCodeType } from 'generated/prisma/client';
import { OnboardingDataSchema, UserSchema } from 'src/shared/models/sharedUser.model';
import z from 'zod';

export const PasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(100)
  .regex(/[a-z]/, 'Password must contain a lowercase letter')
  .regex(/[A-Z]/, 'Password must contain an uppercase letter')
  .regex(/[^a-zA-Z0-9]/, 'Password must contain a special character');

export const SafeUserSchema = UserSchema.omit({
  password: true,
  totpSecret: true,
  passwordChangedAt: true,
  // Never expose recovery-code hashes to clients.
  recoveryCodes: true,
});

export const OtpRequiredResponseSchema = z.object({
  status: z.literal('require_otp'),
  otpType: z.enum(VerificationCodeType),
  otpToken: z.string(),
  maskedIdentifier: z.string(),
  expiresIn: z.number(),
});

export const AuthSuccessResponseSchema = z.object({
  status: z.literal('success'),
  accessToken: z.string(),
  user: SafeUserSchema,
});

// When 2FA is enabled the account skips the email OTP entirely and authenticates with a TOTP
// (or recovery) code instead. The client re-submits /auth/login with the code — no token needed.
export const TotpRequiredResponseSchema = z.object({
  status: z.literal('require_totp'),
});

export const RegisterBodySchema = z
  .object({
    name: z.string().min(1).max(100),
    email: z.string().email(),
    password: PasswordSchema,
    confirmPassword: z.string(),
    phoneNumber: z.string().min(9).max(16).optional(),
  })
  .strict()
  .superRefine(({ confirmPassword, password }, ctx) => {
    if (confirmPassword !== password) {
      ctx.addIssue({
        code: 'custom',
        message: 'confirmPassword does not match password',
        path: ['confirmPassword'],
      });
    }
  });

export const VerifyOtpBodySchema = z
  .object({
    otpToken: z.string().min(1),
    code: z.string().length(6),
    trustDevice: z.boolean().optional(),
    fingerprint: z.string().min(1).max(200).optional(),
    // Required only when the account has 2FA enabled (verified at login alongside the email OTP).
    totpCode: z.string().length(6).optional(),
  })
  .strict();

export const LoginBodySchema = z
  .object({
    email: z.string().email(),
    password: z.string().min(1).max(100),
    fingerprint: z.string().min(1).max(200).optional(),
    // Second factor when the account has 2FA enabled: one of these is sent on the follow-up login call.
    totpCode: z.string().length(6).optional(),
    recoveryCode: z.string().min(1).max(50).optional(),
  })
  .strict();

export const LoginResSchema = z.discriminatedUnion('status', [
  OtpRequiredResponseSchema,
  TotpRequiredResponseSchema,
  AuthSuccessResponseSchema,
]);

export const ResendOtpBodySchema = z
  .object({
    otpToken: z.string().min(1),
  })
  .strict();

export const ForgotPasswordBodySchema = z
  .object({
    email: z.string().email(),
  })
  .strict();

export const VerifyForgotPasswordBodySchema = z
  .object({
    otpToken: z.string().min(1),
    code: z.string().length(6),
  })
  .strict();

export const ForgotPasswordVerifiedResSchema = z.object({
  status: z.literal('verified'),
  otpToken: z.string(),
  expiresIn: z.number(),
});

export const ResetPasswordBodySchema = z
  .object({
    otpToken: z.string().min(1),
    newPassword: PasswordSchema,
    confirmNewPassword: z.string(),
    fingerprint: z.string().min(1).max(200).optional(),
  })
  .strict()
  .superRefine(({ confirmNewPassword, newPassword }, ctx) => {
    if (confirmNewPassword !== newPassword) {
      ctx.addIssue({
        code: 'custom',
        message: 'confirmNewPassword does not match newPassword',
        path: ['confirmNewPassword'],
      });
    }
  });

export const GetMeResSchema = SafeUserSchema.extend({
  hasPassword: z.boolean(),
  twoFactorEnabled: z.boolean(),
  roleName: z.string(),
});

export const RefreshTokenResSchema = z.object({
  accessToken: z.string(),
  user: SafeUserSchema,
});

export const UpdateProfileBodySchema = z
  .object({
    name: z.string().min(1).max(100).optional(),
    avatar: z.string().max(2048).nullable().optional(),
  })
  .strict();

export const UpdateProfileResSchema = SafeUserSchema;

export const UpdateOnboardingBodySchema = OnboardingDataSchema;

export const UpdateOnboardingResSchema = z.object({
  onboarding: OnboardingDataSchema.nullable(),
  onboardingCompletedAt: z.date().nullable(),
});

export const ChangePasswordBodySchema = z
  .object({
    currentPassword: z.string().min(1).max(100).optional(),
    newPassword: PasswordSchema,
  })
  .strict();

export const DisableTwoFactorBodySchema = z
  .object({
    totpCode: z.string().length(6).optional(),
    recoveryCode: z.string().min(1).max(50).optional(),
  })
  .strict()
  .refine((body) => Boolean(body.totpCode || body.recoveryCode), {
    message: 'A TOTP code or recovery code is required',
    path: ['totpCode'],
  });

// Confirm enrollment: the secret returned by /2fa/setup is only activated after the user proves they can
// generate a valid code from it. Prevents persisting an unverified (possibly mistyped/lost) secret.
export const TwoFactorConfirmBodySchema = z
  .object({
    secret: z.string().min(1),
    totpCode: z.string().length(6),
  })
  .strict();

export const TwoFactorSetupResponseSchema = z.object({
  secret: z.string(),
  uri: z.string(),
});

// Regenerating requires a valid TOTP code to prove the caller still controls the authenticator.
export const RegenerateRecoveryCodesBodySchema = z
  .object({
    totpCode: z.string().length(6),
  })
  .strict();

// Plaintext recovery codes returned exactly once (on enable or regenerate); only hashes are persisted.
export const RecoveryCodesResponseSchema = z.object({
  recoveryCodes: z.array(z.string()),
});

export const GoogleCallbackQuerySchema = z.object({
  code: z.string(),
  state: z.string().optional(),
});

export type RegisterBodyType = z.infer<typeof RegisterBodySchema>;
export type VerifyOtpBodyType = z.infer<typeof VerifyOtpBodySchema>;
export type LoginBodyType = z.infer<typeof LoginBodySchema>;
export type ResendOtpBodyType = z.infer<typeof ResendOtpBodySchema>;
export type ForgotPasswordBodyType = z.infer<typeof ForgotPasswordBodySchema>;
export type VerifyForgotPasswordBodyType = z.infer<typeof VerifyForgotPasswordBodySchema>;
export type ResetPasswordBodyType = z.infer<typeof ResetPasswordBodySchema>;
export type UpdateProfileBodyType = z.infer<typeof UpdateProfileBodySchema>;
export type UpdateOnboardingBodyType = z.infer<typeof UpdateOnboardingBodySchema>;
export type ChangePasswordBodyType = z.infer<typeof ChangePasswordBodySchema>;
export type DisableTwoFactorBodyType = z.infer<typeof DisableTwoFactorBodySchema>;
export type TwoFactorConfirmBodyType = z.infer<typeof TwoFactorConfirmBodySchema>;
export type TwoFactorSetupResponseType = z.infer<typeof TwoFactorSetupResponseSchema>;
export type RegenerateRecoveryCodesBodyType = z.infer<typeof RegenerateRecoveryCodesBodySchema>;
export type RecoveryCodesResponseType = z.infer<typeof RecoveryCodesResponseSchema>;
export type OtpRequiredResponseType = z.infer<typeof OtpRequiredResponseSchema>;
export type TotpRequiredResponseType = z.infer<typeof TotpRequiredResponseSchema>;
export type AuthSuccessResponseType = z.infer<typeof AuthSuccessResponseSchema>;
export type SafeUserType = z.infer<typeof SafeUserSchema>;
