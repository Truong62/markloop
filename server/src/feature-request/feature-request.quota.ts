import { PlanTier } from 'src/shared/constants/plan.constants';

const DAY_MS = 24 * 60 * 60 * 1000;

const FEATURE_REQUEST_WINDOW_DAYS: Record<Exclude<PlanTier, typeof PlanTier.FREE>, number> = {
  [PlanTier.PRO]: 30,
  [PlanTier.MAX]: 7,
};

type FeatureRequestQuotaResult = { allowed: true } | { allowed: false; retryAt: Date | null };

export function checkFeatureRequestQuota(
  tier: PlanTier,
  history: ReadonlyArray<{ createdAt: Date }>,
  now: Date,
): FeatureRequestQuotaResult {
  if (tier === PlanTier.FREE) {
    return history.length === 0 ? { allowed: true } : { allowed: false, retryAt: null };
  }

  const windowMs = FEATURE_REQUEST_WINDOW_DAYS[tier] * DAY_MS;
  const latest = history.reduce<Date | null>(
    (max, req) => (!max || req.createdAt > max ? req.createdAt : max),
    null,
  );
  if (!latest) return { allowed: true };

  const retryAt = new Date(latest.getTime() + windowMs);
  return retryAt <= now ? { allowed: true } : { allowed: false, retryAt };
}
