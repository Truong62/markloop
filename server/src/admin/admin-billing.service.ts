import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Plan, PlanTier, Prisma, SubscriptionStatus } from 'generated/prisma/client';
import { BillingService } from 'src/billing/billing.service';
import { LemonService } from 'src/billing/lemon.service';
import { PlanService } from 'src/billing/plan.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { keyToPublicUrl } from 'src/storage/object-url';
import type { AdminCreateDiscountDTO, AdminFeaturePromoDTO } from './admin.dto';
import { AuditService, type AdminActor } from './audit.service';

const subscriptionInclude = {
  user: { select: { name: true } },
  workspace: { select: { name: true } },
} satisfies Prisma.SubscriptionInclude;

type AdminSubscriptionRow = Prisma.SubscriptionGetPayload<{ include: typeof subscriptionInclude }>;

const toAdminSubscription = (subscription: AdminSubscriptionRow) => ({
  id: subscription.id,
  entityType: subscription.entityType,
  entityName: subscription.user?.name ?? subscription.workspace?.name ?? '—',
  tier: subscription.tier,
  status: subscription.status,
  seats: subscription.seats,
  currentPeriodEnd: subscription.currentPeriodEnd,
});

const toAdminPlan = (plan: Plan) => ({
  id: plan.id,
  tier: plan.tier,
  name: plan.name,
  priceMonthly: plan.priceMonthly,
  maxProjects: plan.maxProjects,
  maxAiFixesMonthly: plan.maxAiFixesMonthly,
  maxStorageBytes: plan.maxStorageBytes === null ? null : plan.maxStorageBytes.toString(),
  maxApiKeys: plan.maxApiKeys,
  maxSeats: plan.maxSeats,
  maxConcurrentWatch: plan.maxConcurrentWatch,
  versionRetention: plan.versionRetention,
  features: plan.features,
});

type UpdatePlanData = {
  name?: string;
  priceMonthly?: number;
  maxProjects?: number | null;
  maxAiFixesMonthly?: number | null;
  maxStorageBytes?: string | null;
  maxApiKeys?: number | null;
  maxSeats?: number | null;
  maxConcurrentWatch?: number | null;
  versionRetention?: number | null;
  features?: Record<string, boolean>;
};

@Injectable()
export class AdminBillingService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly auditService: AuditService,
    private readonly billingService: BillingService,
    private readonly planService: PlanService,
    private readonly lemonService: LemonService,
  ) {}

  async listSubscriptions(params: {
    status?: string;
    tier?: string;
    page: number;
    pageSize: number;
    sortBy?: 'createdAt' | 'status';
    sortDir?: 'asc' | 'desc';
  }) {
    const where: Prisma.SubscriptionWhereInput = {
      ...(params.status ? { status: params.status as SubscriptionStatus } : {}),
      ...(params.tier ? { tier: params.tier as PlanTier } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prismaService.subscription.findMany({
        where,
        include: subscriptionInclude,
        orderBy: { [params.sortBy ?? 'createdAt']: params.sortDir ?? 'desc' },
        skip: (params.page - 1) * params.pageSize,
        take: params.pageSize,
      }),
      this.prismaService.subscription.count({ where }),
    ]);
    return { items: rows.map(toAdminSubscription), total, page: params.page, pageSize: params.pageSize };
  }

  async listPlans() {
    const plans = await this.prismaService.plan.findMany({ orderBy: { priceMonthly: 'asc' } });
    return plans.map(toAdminPlan);
  }

  // Admin-side cancel: cancel on the PROVIDER first (a DB-only flag would be reverted by the next webhook
  // sync), then flag locally. Recorded in the audit trail.
  async cancelSubscription(actor: AdminActor, id: string) {
    const subscription = await this.prismaService.subscription.findUnique({ where: { id } });
    if (!subscription) throw new NotFoundException('Subscription not found');

    await this.billingService.cancelSubscriptionAtProvider(subscription);

    const updated = await this.prismaService.subscription.update({
      where: { id },
      data: { cancelAtPeriodEnd: true },
    });
    await this.auditService.log(actor, 'subscription.cancel', 'subscription', id);
    return toAdminSubscription({ ...updated, user: null, workspace: null });
  }

  async updatePlan(actor: AdminActor, id: string, data: UpdatePlanData) {
    const exists = await this.prismaService.plan.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException('Plan not found');

    const { maxStorageBytes, features, ...rest } = data;
    const patch: Prisma.PlanUpdateInput = {
      ...rest,
      ...(maxStorageBytes !== undefined
        ? { maxStorageBytes: maxStorageBytes === null ? null : BigInt(maxStorageBytes) }
        : {}),
      ...(features !== undefined ? { features } : {}),
    };

    const plan = await this.prismaService.plan.update({ where: { id }, data: patch });
    // Quota gates read Plan rows through PlanService's cache — drop the stale entry so the edit applies now.
    this.planService.invalidatePlanCache(plan.tier);
    await this.auditService.log(actor, 'plan.update', 'plan', id, data);
    return toAdminPlan(plan);
  }

  async listDiscounts() {
    return this.lemonService.listDiscounts();
  }

  async createDiscount(actor: AdminActor, data: AdminCreateDiscountDTO) {
    const variantIds = data.tiers
      ?.map((tier) => this.lemonService.variantIdFor(tier))
      .filter((id): id is string => Boolean(id));

    // Guard against silently widening the scope: if tiers were requested but none map to a configured Lemon
    // variant, an empty list would create a store-wide discount instead of the tier-restricted one the admin asked for.
    if (data.tiers?.length && !variantIds?.length) {
      throw new BadRequestException(
        'None of the selected tiers have a Lemon variant configured (LEMON_VARIANT_*)',
      );
    }

    const discount = await this.lemonService.createDiscount({ ...data, variantIds });
    await this.auditService.log(actor, 'discount.create', 'discount', discount.id, { ...data });
    return discount;
  }

  async deleteDiscount(actor: AdminActor, id: string) {
    await this.lemonService.deleteDiscount(id);
    // Drop the banner if it pointed at this discount — otherwise users keep seeing it and get emailed a dead code.
    await this.prismaService.featuredPromo.updateMany({
      where: { lemonDiscountId: id, isActive: true },
      data: { isActive: false },
    });
    await this.auditService.log(actor, 'discount.delete', 'discount', id);
  }

  async getFeaturedPromo() {
    const promo = await this.prismaService.featuredPromo.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!promo) return null;
    return { ...promo, backgroundImage: keyToPublicUrl(promo.backgroundImage) };
  }

  // Only one promo is featured at a time — deactivate the rest instead of deleting so past claims stay intact.
  async featurePromo(actor: AdminActor, data: AdminFeaturePromoDTO) {
    const promo = await this.prismaService.$transaction(async (tx) => {
      await tx.featuredPromo.updateMany({ where: { isActive: true }, data: { isActive: false } });
      return tx.featuredPromo.create({ data: { ...data, isActive: true } });
    });
    await this.auditService.log(actor, 'promo.feature', 'featuredPromo', promo.id, { ...data });
    return promo;
  }

  async unfeaturePromo(actor: AdminActor) {
    await this.prismaService.featuredPromo.updateMany({
      where: { isActive: true },
      data: { isActive: false },
    });
    await this.auditService.log(actor, 'promo.unfeature', 'featuredPromo', 'active');
  }
}
