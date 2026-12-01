import api from '@/axios'
import { AxiosError } from 'axios'

export type PlanTier = 'FREE' | 'PRO' | 'MAX'

// Tier ordering (for upgrade/downgrade comparison). Matches the ascending price order on the server (PERSONAL_TIERS).
export const PLAN_RANK: Record<PlanTier, number> = { FREE: 0, PRO: 1, MAX: 2 }

// cents → "$9.99" (drop ".00" for whole amounts). Shared by every place that displays a plan price.
export function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2).replace(/\.00$/, '')}`
}
export type SubscriptionStatus =
  | 'ACTIVE'
  | 'TRIALING'
  | 'PAST_DUE'
  | 'CANCELED'
  | 'INCOMPLETE'

export interface PlanFeatures {
  canCreateVersion: boolean
  canUseAiFix: boolean
  canWatch: boolean
  sso: boolean
  audit: boolean
}

export interface Plan {
  tier: PlanTier
  name: string
  priceMonthly: number
  maxProjects: number | null
  maxAiFixesMonthly: number | null
  maxStorageBytes: number | null
  maxApiKeys: number | null
  maxConcurrentWatch: number | null
  features: PlanFeatures
  personal: boolean
}

export interface UsageMetric {
  used: number
  limit: number | null
}

export interface Subscription {
  tier: PlanTier
  status: SubscriptionStatus
  seats: number
  cancelAtPeriodEnd: boolean
  currentPeriodEnd: string | null
  features: PlanFeatures
  usage: {
    aiFixes: UsageMetric
    images: UsageMetric
    projects: UsageMetric
    apiKeys: UsageMetric
  }
}

export interface QuotaError {
  code: 'QUOTA_EXCEEDED' | 'FEATURE_LOCKED'
  metric: string
  limit: number | null
  used: number
  requiredTier: PlanTier | null
  upgradeUrl: string
}

// Plan defs are immutable within a session → cache so /pricing and /subscription don't refetch on every open.
let plansCache: Plan[] | null = null

export const billingService = {
  async listPlans(): Promise<Plan[]> {
    if (plansCache) return plansCache
    const { data } = await api.get<{ data: Plan[] }>('/billing/plans')
    plansCache = data.data
    return plansCache
  },

  async getSubscription(workspaceId?: string): Promise<Subscription> {
    const { data } = await api.get<Subscription>('/billing/subscription', {
      params: workspaceId ? { workspaceId } : undefined,
    })
    return data
  },

  async checkout(tier: PlanTier, workspaceId?: string): Promise<string> {
    const { data } = await api.post<{ url: string }>('/billing/checkout', {
      tier,
      workspaceId,
    })
    return data.url
  },

  async portal(workspaceId?: string): Promise<string> {
    const { data } = await api.post<{ url: string }>('/billing/portal', {
      workspaceId,
    })
    return data.url
  },

  // Switch plan Pro↔Max (already on a paid sub). Free→paid uses checkout().
  async changePlan(tier: PlanTier): Promise<void> {
    await api.post('/billing/change-plan', { tier })
  },

  async cancel(): Promise<void> {
    await api.post('/billing/cancel', {})
  },

  async resume(): Promise<void> {
    await api.post('/billing/resume', {})
  },

  async getPromo(): Promise<Promo | null> {
    const { data } = await api.get<Promo | null>('/billing/promo')
    return data
  },

  async claimPromo(): Promise<void> {
    await api.post('/billing/promo/claim', {})
  },
}

export interface Promo {
  title: string
  message: string
  backgroundImage?: string | null
}

// Returns a QuotaError if the error is a 402 from the billing gate (FEATURE_LOCKED / QUOTA_EXCEEDED), otherwise null.
export function quotaErrorFrom(err: unknown): QuotaError | null {
  if (err instanceof AxiosError && err.response?.status === 402) {
    const data = err.response.data as Partial<QuotaError> | undefined
    if (data?.code === 'QUOTA_EXCEEDED' || data?.code === 'FEATURE_LOCKED') {
      return data as QuotaError
    }
  }
  return null
}
