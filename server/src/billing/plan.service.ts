import { Injectable } from '@nestjs/common';
import type { Plan, Prisma } from 'generated/prisma/client';
import { FeatureLockedException, QuotaExceededException } from 'src/billing/billing.error';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  BillingEntityType,
  DEFAULT_USER_TIER,
  DEFAULT_WORKSPACE_TIER,
  type PlanFeatures,
  PlanTier,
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

  constructor(private readonly prisma: PrismaService) {}

  static currentPeriod(now = new Date()): string {
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  }

  // Stock metric in bytes (storage) accumulates permanently → fixed period "all", never resets monthly.
  private static readonly LIFETIME_METRICS = new Set(['storage_bytes']);

  private periodFor(metric: string): string {
    return PlanService.LIFETIME_METRICS.has(metric) ? 'all' : PlanService.currentPeriod();
  }

  private async getPlan(tier: PlanTier): Promise<Plan> {
    const cached = this.planCache.get(tier);
    if (cached && cached.expiresAt > Date.now()) return cached.plan;
    const plan = await this.prisma.plan.findUnique({ where: { tier } });
    if (!plan) throw new Error(`Plan tier ${tier} not seeded — run yarn db:seed`);
    this.planCache.set(tier, { plan, expiresAt: Date.now() + PlanService.PLAN_CACHE_TTL_MS });
    return plan;
  }

  // Called after an admin edits a Plan row so this instance serves the new limits immediately.
  invalidatePlanCache(tier?: PlanTier): void {
    if (tier) this.planCache.delete(tier);
    else this.planCache.clear();
  }

  // Resolve the entity that bears the quota for an action:
  //   workspaceId present → quota on the Workspace (the owner pays)
  //   absent → quota on the User (standalone project / personal action)
  async resolveContext(userId: string, workspaceId?: string | null): Promise<BillingContext> {
    if (workspaceId) {
      const sub = await this.prisma.subscription.findUnique({ where: { workspaceId } });
      const tier = sub && ACTIVE_STATUSES.includes(sub.status) ? sub.tier : DEFAULT_WORKSPACE_TIER;
      return {
        entityType: BillingEntityType.WORKSPACE,
        entityId: workspaceId,
        tier,
        plan: await this.getPlan(tier),
        status: sub?.status ?? SubscriptionStatus.ACTIVE,
        seats: sub?.seats ?? 1,
      };
    }

    const sub = await this.prisma.subscription.findUnique({ where: { userId } });
    const tier = sub && ACTIVE_STATUSES.includes(sub.status) ? sub.tier : DEFAULT_USER_TIER;
    return {
      entityType: BillingEntityType.USER,
      entityId: userId,
      tier,
      plan: await this.getPlan(tier),
      status: sub?.status ?? SubscriptionStatus.ACTIVE,
      seats: sub?.seats ?? 1,
    };
  }

  // Billing entity that bears a project's quota: workspace (if any) → owner → null (guest pool).
  async resolveContextForProject(projectId: string): Promise<BillingContext | null> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { ownerId: true, workspaceId: true },
    });
    if (!project) return null;
    if (project.workspaceId) return this.resolveContext('', project.workspaceId);
    if (project.ownerId) return this.resolveContext(project.ownerId);
    return null;
  }

  features(ctx: BillingContext): PlanFeatures {
    return ctx.plan.features as unknown as PlanFeatures;
  }

  canUseFeature(ctx: BillingContext, feature: keyof PlanFeatures): boolean {
    return this.features(ctx)[feature] === true;
  }

  private limitFor(ctx: BillingContext, metric: string): number | null {
    switch (metric) {
      case 'ai_fixes':
        return ctx.plan.maxAiFixesMonthly;
      case 'projects':
        return ctx.plan.maxProjects;
      case 'api_keys':
        return ctx.plan.maxApiKeys;
      case 'concurrent_watch':
        return ctx.plan.maxConcurrentWatch;
      case 'seats':
        return ctx.plan.maxSeats;
      case 'storage_bytes':
        return ctx.plan.maxStorageBytes === null ? null : Number(ctx.plan.maxStorageBytes);
      default:
        return null;
    }
  }

  // Count current usage for "stock" metrics (no monthly reset): projects/api_keys.
  private async currentCount(ctx: BillingContext, metric: string): Promise<number> {
    if (metric === 'projects') {
      return ctx.entityType === BillingEntityType.WORKSPACE
        ? this.prisma.project.count({ where: { workspaceId: ctx.entityId } })
        : this.prisma.project.count({ where: { ownerId: ctx.entityId, workspaceId: null } });
    }
    if (metric === 'api_keys') {
      return this.prisma.apiKey.count({ where: { ownerId: ctx.entityId } });
    }
    // counter-based metrics: ai_fixes/images on a monthly cycle, storage_bytes accumulated ("all").
    const counter = await this.prisma.usageCounter.findUnique({
      where: {
        entityType_entityId_metric_period: {
          entityType: ctx.entityType,
          entityId: ctx.entityId,
          metric,
          period: this.periodFor(metric),
        },
      },
    });
    return Number(counter?.count ?? 0);
  }

  async checkQuota(ctx: BillingContext, metric: string, addend = 1): Promise<QuotaCheck> {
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

  // Increment counter: ai_fixes/images on a monthly cycle, storage_bytes accumulated ("all"). Atomic upsert+increment.
  // Pass `tx` to enlist the increment in a caller's transaction (so it commits/rolls back with the apply).
  async increment(ctx: BillingContext, metric: string, by = 1, tx?: Prisma.TransactionClient): Promise<void> {
    const period = this.periodFor(metric);
    await (tx ?? this.prisma).usageCounter.upsert({
      where: {
        entityType_entityId_metric_period: {
          entityType: ctx.entityType,
          entityId: ctx.entityId,
          metric,
          period,
        },
      },
      create: { entityType: ctx.entityType, entityId: ctx.entityId, metric, period, count: BigInt(by) },
      update: { count: { increment: BigInt(by) } },
    });
  }
}
