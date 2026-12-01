import api, { getRefreshedSession, tokenStore } from '@/axios'
import { getDeviceFingerprint } from '@/lib/fingerprint'

export type UserStatus = 'PENDING' | 'ACTIVE' | 'INACTIVE' | 'BLOCKED'

export type OnboardingRole =
  | 'product'
  | 'design'
  | 'engineering'
  | 'founder'
  | 'other'
export type OnboardingTeamSize = 'solo' | '2-5' | '6-20' | '21plus'
export type OnboardingGoal =
  | 'team-feedback'
  | 'ai-autofix'
  | 'client-review'
  | 'exploring'
export type PrototypeTool =
  | 'figma-make'
  | 'v0'
  | 'lovable'
  | 'framer'
  | 'vercel'
  | 'other'

export interface OnboardingProfile {
  role?: OnboardingRole
  // Multi-select: `role`/`goal` keep the first pick for backward compatibility;
  // `roles`/`goals` carry the full selection (additive server contract).
  roles?: OnboardingRole[]
  roleOther?: string
  teamSize?: OnboardingTeamSize
  goal?: OnboardingGoal
  goals?: OnboardingGoal[]
  prototypeTools?: PrototypeTool[]
  prototypeToolOther?: string
}

export interface OnboardingPayload extends OnboardingProfile {
  skipped?: boolean
  completed?: boolean
  step?: number
}

export interface User {
  id: string
  email: string
  name: string
  phoneNumber: string | null
  avatar: string | null
  status: UserStatus
  roleId: string
  roleName: string
  createdAt: string
  updatedAt: string
  // Lead-capture onboarding (PATCH /auth/me/onboarding). Optional: existing
  // sessions and the not-yet-shipped backend field may omit these.
  onboarding?: OnboardingProfile | null
  onboardingCompletedAt?: string | null
}

export interface MessageResponse {
  message: string
}

export type OtpType = 'REGISTER' | 'FORGOT_PASSWORD' | 'LOGIN' | 'DISABLE_2FA'

export interface OtpRequiredResponse {
  status: 'require_otp'
  otpType: OtpType
  otpToken: string
  maskedIdentifier: string
  expiresIn: number
}

export interface AuthSuccessResponse {
  status: 'success'
  accessToken: string
  user: User
}

// 2FA is enabled: re-submit /auth/login with a totpCode or recoveryCode (no email OTP is sent).
export interface TotpRequiredResponse {
  status: 'require_totp'
}

export type LoginResponse =
  | OtpRequiredResponse
  | TotpRequiredResponse
  | AuthSuccessResponse

export interface ForgotPasswordVerifiedResponse {
  status: 'verified'
  otpToken: string
  expiresIn: number
}

export interface LoginPayload {
  email: string
  password: string
  // Second factor, sent on the follow-up call when the account has 2FA enabled.
  totpCode?: string
  recoveryCode?: string
}

export interface TwoFactorSetupResponse {
  secret: string
  uri: string
}

export interface RecoveryCodesResponse {
  recoveryCodes: string[]
}

export interface RegisterPayload {
  name: string
  email: string
  password: string
  confirmPassword: string
  phoneNumber?: string
}

export interface VerifyOtpPayload {
  otpToken: string
  code: string
  trustDevice?: boolean
}

export interface ResetPasswordPayload {
  otpToken: string
  newPassword: string
  confirmNewPassword: string
}

export interface ChangePasswordPayload {
  currentPassword?: string
  newPassword: string
}

function adoptSession(data: AuthSuccessResponse): AuthSuccessResponse {
  tokenStore.set(data.accessToken)
  return data
}

// Fingerprint is a hardening measure; failing to compute it must not block the login flow.
async function deviceFingerprint(): Promise<string | undefined> {
  try {
    return await getDeviceFingerprint()
  } catch {
    return undefined
  }
}

export const authService = {
  async login(payload: LoginPayload): Promise<LoginResponse> {
    const { data } = await api.post<LoginResponse>('/auth/login', {
      ...payload,
      fingerprint: await deviceFingerprint(),
    })
    if (data.status === 'success') adoptSession(data)
    return data
  },

  async verifyLogin(payload: VerifyOtpPayload): Promise<AuthSuccessResponse> {
    const { data } = await api.post<AuthSuccessResponse>('/auth/login/verify', {
      ...payload,
      fingerprint: await deviceFingerprint(),
    })
    return adoptSession(data)
  },

  async register(payload: RegisterPayload): Promise<OtpRequiredResponse> {
    const { data } = await api.post<OtpRequiredResponse>(
      '/auth/register',
      payload,
    )
    return data
  },

  async verifyRegister(
    payload: VerifyOtpPayload,
  ): Promise<AuthSuccessResponse> {
    const { data } = await api.post<AuthSuccessResponse>(
      '/auth/register/verify',
      { ...payload, fingerprint: await deviceFingerprint() },
    )
    return adoptSession(data)
  },

  async forgotPassword(email: string): Promise<OtpRequiredResponse> {
    const { data } = await api.post<OtpRequiredResponse>(
      '/auth/forgot-password',
      { email },
    )
    return data
  },

  async verifyForgotPassword(payload: {
    otpToken: string
    code: string
  }): Promise<ForgotPasswordVerifiedResponse> {
    const { data } = await api.post<ForgotPasswordVerifiedResponse>(
      '/auth/forgot-password/verify',
      payload,
    )
    return data
  },

  async resetPassword(
    payload: ResetPasswordPayload,
  ): Promise<AuthSuccessResponse> {
    const { data } = await api.post<AuthSuccessResponse>(
      '/auth/forgot-password/reset',
      { ...payload, fingerprint: await deviceFingerprint() },
    )
    return adoptSession(data)
  },

  async resendOtp(otpToken: string): Promise<OtpRequiredResponse> {
    const { data } = await api.post<OtpRequiredResponse>('/auth/otp/resend', {
      otpToken,
    })
    return data
  },

  async updateProfile(payload: {
    name?: string
    avatar?: string | null
  }): Promise<User> {
    const { data } = await api.patch<User>('/auth/me', payload)
    return data
  },

  // Best-effort onboarding progress sync. Callers fire-and-forget (`void`); this
  // never throws and never blocks the wizard — one silent retry, then give up.
  async updateOnboarding(payload: OnboardingPayload): Promise<void> {
    try {
      await api.patch('/auth/me/onboarding', payload)
    } catch {
      try {
        await new Promise((r) => setTimeout(r, 400))
        await api.patch('/auth/me/onboarding', payload)
      } catch {
        // Non-blocking: onboarding state is nice-to-have, not required to proceed.
      }
    }
  },

  async getMe(): Promise<
    User & { hasPassword: boolean; twoFactorEnabled: boolean }
  > {
    const { data } = await api.get<
      User & { hasPassword: boolean; twoFactorEnabled: boolean }
    >('/auth/me')
    return data
  },

  async setupTwoFactor(): Promise<TwoFactorSetupResponse> {
    const { data } = await api.post<TwoFactorSetupResponse>('/auth/2fa/setup')
    return data
  },

  async confirmTwoFactor(payload: {
    secret: string
    totpCode: string
  }): Promise<RecoveryCodesResponse> {
    const { data } = await api.post<RecoveryCodesResponse>(
      '/auth/2fa/confirm',
      payload,
    )
    return data
  },

  async disableTwoFactor(payload: {
    totpCode?: string
    recoveryCode?: string
  }): Promise<MessageResponse> {
    const { data } = await api.post<MessageResponse>('/auth/2fa/disable', payload)
    return data
  },

  async regenerateRecoveryCodes(payload: {
    totpCode: string
  }): Promise<RecoveryCodesResponse> {
    const { data } = await api.post<RecoveryCodesResponse>(
      '/auth/2fa/recovery-codes/regenerate',
      payload,
    )
    return data
  },

  async changePassword(
    payload: ChangePasswordPayload,
  ): Promise<MessageResponse> {
    const { data } = await api.post<MessageResponse>(
      '/auth/change-password',
      payload,
    )
    return data
  },

  async getGoogleAuthUrl(): Promise<{ url: string }> {
    const { data } = await api.get<{ url: string }>('/auth/google')
    return data
  },

  async logout(): Promise<void> {
    try {
      await api.post('/auth/logout')
    } finally {
      tokenStore.clear()
    }
  },

  async bootstrapSession(): Promise<User | null> {
    try {
      const { user } = await getRefreshedSession()
      return user
    } catch {
      return null
    }
  },
}
