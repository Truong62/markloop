// Static plan data — snapshot of GET /billing/plans from the backend.
// Update this file when plans change on the server (plan.constants.ts).

export type PlanTier = "FREE" | "PRO" | "MAX";

export interface Plan {
  tier: PlanTier;
  name: string;
  priceMonthly: number; // cents
  maxProjects: number | null;
  maxAiFixesMonthly: number | null;
  maxStorageBytes: number | null;
  maxApiKeys: number | null;
  maxConcurrentWatch: number | null;
  features: {
    sso: boolean;
    audit: boolean;
    canWatch: boolean;
    canUseAiFix: boolean;
    canCreateVersion: boolean;
  };
  personal: boolean;
}

export const PRICING_PLANS: Plan[] = [
  {
    tier: "FREE",
    name: "Free",
    priceMonthly: 0,
    maxProjects: 10,
    maxAiFixesMonthly: 0,
    maxStorageBytes: 209715200,
    maxApiKeys: 1,
    maxConcurrentWatch: 1,
    features: {
      sso: false,
      audit: false,
      canWatch: true,
      canUseAiFix: false,
      canCreateVersion: false,
    },
    personal: true,
  },
  {
    tier: "PRO",
    name: "Pro",
    priceMonthly: 999,
    maxProjects: 50,
    maxAiFixesMonthly: 300,
    maxStorageBytes: 5368709120,
    maxApiKeys: 5,
    maxConcurrentWatch: null,
    features: {
      sso: false,
      audit: false,
      canWatch: true,
      canUseAiFix: true,
      canCreateVersion: true,
    },
    personal: true,
  },
  {
    tier: "MAX",
    name: "Max",
    priceMonthly: 1999,
    maxProjects: 100,
    maxAiFixesMonthly: null,
    maxStorageBytes: 21474836480,
    maxApiKeys: 15,
    maxConcurrentWatch: null,
    features: {
      sso: false,
      audit: false,
      canWatch: true,
      canUseAiFix: true,
      canCreateVersion: true,
    },
    personal: true,
  },
];

// cents → "$9.99" (drop ".00" for whole amounts), same rule as the app
export function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2).replace(/\.00$/, "")}`;
}

const MB = 1024 * 1024;
const GB = 1024 * MB;

export function formatBytes(bytes: number): string {
  return bytes >= GB ? `${bytes / GB} GB` : `${Math.round(bytes / MB)} MB`;
}
