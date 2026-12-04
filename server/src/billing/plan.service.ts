import { Injectable } from '@nestjs/common';
import type { Plan, Prisma } from 'generated/prisma/client';
import { FeatureLockedException, QuotaExceededException } from 'src/billing/billing.error';
import { BillingRepository } from 'src/billing/billing.repo';
import {
  BillingEntityType,
  DEFAULT_USER_TIER,
  DEFAULT_WORKSPACE_TIER,
  type PlanFeatures,
  PlanTier,
  type QuotaMetric,
  SubscriptionStatus,
} from 'src/shared/constants/plan.constants';

export interface BillingContext {
  entityType: BillingEntityType;
  entityId: string;
  tier: PlanTier;
  plan: Plan;
  status: SubscriptionStatus;
  seats: number;
}

export interface QuotaCheck {
  ok: boolean;
  used: number;
  limit: number | null;
}

export const ACTIVE_STATUSES: SubscriptionStatus[] = [
  SubscriptionStatus.ACTIVE,
  SubscriptionStatus.TRIALING,
  // PAST_DUE is still within the grace period → keep access, don't lock out immediately.
  SubscriptionStatus.PAST_DUE,
];

@Injectable()
export class PlanService {
  // Short TTL: admin plan edits invalidate the local cache directly; OTHER instances (no shared cache)
  // converge once their entry expires.
  private static readonly PLAN_CACHE_TTL_MS = 60_000;
  private planCache = new Map<PlanTier, { plan: Plan; expiresAt: number }>();

  constructor(private readonly billingRepository: BillingRepository) {}

  static currentPeriod(now = new Date()): string {
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  }

  private static readonly LIFETIME_PERIOD = 'all';
  private static readonly LIFETIME_METRICS = new Set<QuotaMetric>(['storage_bytes']);

  private periodFor(metric: QuotaMetric): string {
    return PlanService.LIFETIME_METRICS.has(metric)
      ? PlanService.LIFETIME_PERIOD
      : PlanService.currentPeriod();
  }

  private async getPlan(tier: PlanTier): Promise<Plan> {
    const cached = this.planCache.get(tier);
    if (cached && cached.expiresAt > Date.now()) return cached.plan;
    const plan = await this.billingRepository.findPlanByTier(tier);
    if (!plan) throw new Error(`Plan tier ${tier} not seeded — run yarn db:seed`);
    this.planCache.set(tier, { plan, expiresAt: Date.now() + PlanService.PLAN_CACHE_TTL_MS });
    return plan;
  }

  invalidatePlanCache(tier: PlanTier): void {
    this.planCache.delete(tier);
  }

  async resolveContext(userId: string, workspaceId?: string | null): Promise<BillingContext> {
    const entityType = workspaceId ? BillingEntityType.WORKSPACE : BillingEntityType.USER;
    const entityId = workspaceId || userId;
    const defaultTier = workspaceId ? DEFAULT_WORKSPACE_TIER : DEFAULT_USER_TIER;

    const subscription = await this.billingRepository.findSubscriptionByEntity(entityType, entityId);
    const tier =
      subscription && ACTIVE_STATUSES.includes(subscription.status) ? subscription.tier : defaultTier;
    return {
      entityType,
      entityId,
      tier,
      plan: await this.getPlan(tier),
      status: subscription?.status ?? SubscriptionStatus.ACTIVE,
      seats: subscription?.seats ?? 1,
    };
  }

  async resolveContextForProject(projectId: string): Promise<BillingContext | null> {
    const project = await this.billingRepository.findProjectOwnership(projectId);
    if (!project) return null;
    if (project.workspaceId) return this.resolveContext('', project.workspaceId);
    if (project.ownerId) return this.resolveContext(project.ownerId);
    return null;
  }

  canUseFeature(ctx: BillingContext, feature: keyof PlanFeatures): boolean {
    return (ctx.plan.features as unknown as PlanFeatures)[feature] === true;
  }

  private limitFor(ctx: BillingContext, metric: QuotaMetric): number | null {
    switch (metric) {
      case 'ai_fixes':
        return ctx.plan.maxAiFixesMonthly;
      case 'projects':
        return ctx.plan.maxProjects;
      case 'api_keys':
        return ctx.plan.maxApiKeys;
      case 'storage_bytes':
        return ctx.plan.maxStorageBytes === null ? null : Number(ctx.plan.maxStorageBytes);
      default:
        return null;
    }
  }

  private async currentCount(ctx: BillingContext, metric: QuotaMetric): Promise<number> {
    if (metric === 'projects') {
      return ctx.entityType === BillingEntityType.WORKSPACE
        ? this.billingRepository.countWorkspaceProjects(ctx.entityId)
        : this.billingRepository.countPersonalProjects(ctx.entityId);
    }
    if (metric === 'api_keys') {
      return this.billingRepository.countApiKeysByOwner(ctx.entityId);
    }
    return this.billingRepository.findUsageCount({
      entityType: ctx.entityType,
      entityId: ctx.entityId,
      metric,
      period: this.periodFor(metric),
    });
  }

  async checkQuota(ctx: BillingContext, metric: QuotaMetric, addend = 1): Promise<QuotaCheck> {
    const limit = this.limitFor(ctx, metric);
    if (limit === null) return { ok: true, used: 0, limit: null };
    const used = await this.currentCount(ctx, metric);
    return { ok: used + addend <= limit, used, limit };
  }

  // Gate an AI auto-fix action by a project's billing entity: throws 402 (FeatureLocked / QuotaExceeded) when
  // the plan lacks canUseAiFix or the monthly ai_fixes quota is exhausted. Guest pool (no entity) is not gated.
  // Shared by every AI-fix entry point (MCP tools, REST /ai, pin auto-fix) so the gate can't drift between them.
  async assertCanUseAiFix(projectId: string): Promise<void> {
    const ctx = await this.resolveContextForProject(projectId);
    if (!ctx) return;
    if (!this.canUseFeature(ctx, 'canUseAiFix')) {
      throw new FeatureLockedException({ metric: 'ai_fixes', requiredTier: null });
    }
    const quota = await this.checkQuota(ctx, 'ai_fixes');
    if (!quota.ok) {
      throw new QuotaExceededException({
        metric: 'ai_fixes',
        limit: quota.limit,
        used: quota.used,
        requiredTier: null,
      });
    }
  }

  // Meter one AI auto-fix after a successful publish. No-op for the guest pool.
  async recordAiFix(projectId: string): Promise<void> {
    const ctx = await this.resolveContextForProject(projectId);
    if (ctx) await this.increment(ctx, 'ai_fixes');
  }

  // Storage: reject (402) if adding `bytes` would exceed the plan ceiling, otherwise accumulate into the "all" counter.
  // Call before writing a file to S3. No reservation/2-phase: the estimate is good enough; a single-write drift is negligible.
  async recordStorage(ctx: BillingContext, bytes: number): Promise<void> {
    if (bytes <= 0) return;
    const quota = await this.checkQuota(ctx, 'storage_bytes', bytes);
    if (!quota.ok) {
      throw new QuotaExceededException({
        metric: 'storage_bytes',
        limit: quota.limit,
        used: quota.used,
        requiredTier: null,
      });
    }
    await this.increment(ctx, 'storage_bytes', bytes);
  }

  async increment(
    ctx: BillingContext,
    metric: QuotaMetric,
    by = 1,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    await this.billingRepository.incrementUsageCounter(
      { entityType: ctx.entityType, entityId: ctx.entityId, metric, period: this.periodFor(metric) },
      by,
      tx,
    );
  }
}
