import type { TFunction } from 'i18next'
import { z } from 'zod'

export const passwordRules = [
  { key: 'min', test: (password: string) => password.length >= 8 },
  { key: 'lower', test: (password: string) => /[a-z]/.test(password) },
  { key: 'upper', test: (password: string) => /[A-Z]/.test(password) },
  {
    key: 'special',
    test: (password: string) => /[^a-zA-Z0-9]/.test(password),
  },
] as const

export type PasswordRuleKey = (typeof passwordRules)[number]['key']

export function passwordSchema(t: TFunction) {
  return z
    .string()
    .min(8, t('auth.validation.passwordMin'))
    .regex(/[a-z]/, t('auth.validation.passwordLower'))
    .regex(/[A-Z]/, t('auth.validation.passwordUpper'))
    .regex(/[^a-zA-Z0-9]/, t('auth.validation.passwordSpecial'))
}

export function isStrongPassword(password: string): boolean {
  return passwordRules.every((rule) => rule.test(password))
}
