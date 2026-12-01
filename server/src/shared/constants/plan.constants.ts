export { BillingEntityType, PlanTier, SubscriptionStatus } from 'generated/prisma/client';

import { PlanTier } from 'generated/prisma/client';

const GB = 1024 * 1024 * 1024;
const MB = 1024 * 1024;

export interface PlanFeatures {
  canCreateVersion: boolean;
  canUseAiFix: boolean;
  canWatch: boolean;
  sso: boolean;
  audit: boolean;
}

export interface PlanDefinition {
  tier: PlanTier;
  name: string;
  priceMonthly: number; // cents
  stripePriceEnv: string | null; // env var name holding the Stripe price id
  lemonVariantEnv: string | null; // env var name holding the Lemon Squeezy variant id
  maxProjects: number | null;
  maxAiFixesMonthly: number | null;
  maxStorageBytes: number | null;
  maxApiKeys: number | null;
  maxSeats: number | null;
  maxConcurrentWatch: number | null;
  versionRetention: number | null;
  features: PlanFeatures;
}

// null = unlimited, 0 = fully locked. Free is the default entity when a user/workspace has no subscription.
export const PLAN_DEFINITIONS: Record<PlanTier, PlanDefinition> = {
  [PlanTier.FREE]: {
    tier: PlanTier.FREE,
    name: 'Free',
    priceMonthly: 0,
    stripePriceEnv: null,
    lemonVariantEnv: null,
    maxProjects: 10,
    maxAiFixesMonthly: 0,
    maxStorageBytes: 200 * MB,
    maxApiKeys: 1,
    maxSeats: 1,
    maxConcurrentWatch: 1,
    versionRetention: 0,
    features: { canCreateVersion: false, canUseAiFix: false, canWatch: true, sso: false, audit: false },
  },
  [PlanTier.PRO]: {
    tier: PlanTier.PRO,
    name: 'Pro',
    priceMonthly: 999,
    stripePriceEnv: 'STRIPE_PRICE_PRO',
    lemonVariantEnv: 'LEMON_VARIANT_PRO',
    maxProjects: 50,
    maxAiFixesMonthly: 300,
    maxStorageBytes: 5 * GB,
    maxApiKeys: 5,
    maxSeats: 1,
    maxConcurrentWatch: null,
    versionRetention: 100,
    features: { canCreateVersion: true, canUseAiFix: true, canWatch: true, sso: false, audit: false },
  },
  [PlanTier.MAX]: {
    tier: PlanTier.MAX,
    name: 'Max',
    priceMonthly: 1999,
    stripePriceEnv: 'STRIPE_PRICE_MAX',
    lemonVariantEnv: 'LEMON_VARIANT_MAX',
    maxProjects: 100,
    maxAiFixesMonthly: null,
    maxStorageBytes: 20 * GB,
    maxApiKeys: 15,
    maxSeats: 1,
    maxConcurrentWatch: null,
    versionRetention: null,
    features: { canCreateVersion: true, canUseAiFix: true, canWatch: true, sso: false, audit: false },
  },
};

// Tiers available for USER (personal). Workspaces always use Free (no paid plan for workspaces yet).
export const PERSONAL_TIERS: PlanTier[] = [PlanTier.FREE, PlanTier.PRO, PlanTier.MAX];

// Workspaces have no paid plan yet, so always Free.
export const DEFAULT_USER_TIER = PlanTier.FREE;
export const DEFAULT_WORKSPACE_TIER = PlanTier.FREE;
