import type { PlanTier } from 'generated/prisma/client';

const DAY_MS = 24 * 60 * 60 * 1000;

export type QuotaCheck = { allowed: true } | { allowed: false; retryAt: Date | null };

// Per-plan cap on creating feature requests:
//   FREE → 1 total (ever). PRO → 1 per 30 days. MAX → 1 per 7 days.
// Pure function so the policy is trivially testable. `history` = the user's existing requests (createdAt only).
export function checkFeatureRequestQuota(
  tier: PlanTier,
  history: ReadonlyArray<{ createdAt: Date }>,
  now: Date,
): QuotaCheck {
  if (tier === 'FREE') {
    return history.length === 0 ? { allowed: true } : { allowed: false, retryAt: null };
  }

  const windowMs = (tier === 'MAX' ? 7 : 30) * DAY_MS;
  const latest = history.reduce<Date | null>(
    (max, req) => (!max || req.createdAt > max ? req.createdAt : max),
    null,
  );
  if (!latest) return { allowed: true };

  const retryAt = new Date(latest.getTime() + windowMs);
  return retryAt <= now ? { allowed: true } : { allowed: false, retryAt };
}
