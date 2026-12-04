import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Plan, Prisma } from 'generated/prisma/client';
import { BillingService } from 'src/billing/billing.service';
import { LemonService } from 'src/billing/lemon.service';
import { PlanService } from 'src/billing/plan.service';
import { keyToPublicUrl } from 'src/storage/object-url';
import type { AdminActor } from './admin-actor.decorator';
import { AdminBillingRepo, type AdminSubscriptionRow } from './admin-billing.repo';
import { toPage } from './admin-pagination';
import { UNKNOWN_NAME } from './admin.constants';
import type {
  AdminCreateDiscountDTO,
  AdminFeaturePromoDTO,
  AdminSubscriptionListQueryDTO,
  AdminUpdatePlanDTO,
} from './admin.dto';
import { AuditService } from './audit.service';

const toAdminSubscription = (subscription: AdminSubscriptionRow) => ({
  id: subscription.id,
  entityType: subscription.entityType,
  entityName: subscription.user?.name ?? subscription.workspace?.name ?? UNKNOWN_NAME,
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

@Injectable()
export class AdminBillingService {
  constructor(
    private readonly adminBillingRepo: AdminBillingRepo,
    private readonly auditService: AuditService,
    private readonly billingService: BillingService,
    private readonly planService: PlanService,
    private readonly lemonService: LemonService,
  ) {}

  async listSubscriptions(params: AdminSubscriptionListQueryDTO) {
    const { rows, total } = await this.adminBillingRepo.findSubscriptions(params);
    return toPage(rows.map(toAdminSubscription), total, params);
  }

  async listPlans() {
    const plans = await this.adminBillingRepo.findPlans();
    return plans.map(toAdminPlan);
  }

  async cancelSubscription(actor: AdminActor, id: string) {
    const subscription = await this.adminBillingRepo.findSubscriptionById(id);
    if (!subscription) throw new NotFoundException('Subscription not found');

    await this.billingService.cancelSubscriptionAtProvider(subscription);

    const updated = await this.adminBillingRepo.markSubscriptionCancelAtPeriodEnd(id);
    await this.auditService.log(actor, 'subscription.cancel', 'subscription', id);
    return toAdminSubscription({ ...updated, user: null, workspace: null });
  }

  async updatePlan(actor: AdminActor, id: string, data: AdminUpdatePlanDTO) {
    const existingPlan = await this.adminBillingRepo.findPlanById(id);
    if (!existingPlan) throw new NotFoundException('Plan not found');

    const { maxStorageBytes, features, ...rest } = data;
    const patch: Prisma.PlanUpdateInput = {
      ...rest,
      ...(maxStorageBytes !== undefined
        ? { maxStorageBytes: maxStorageBytes === null ? null : BigInt(maxStorageBytes) }
        : {}),
      ...(features !== undefined ? { features } : {}),
    };

    const plan = await this.adminBillingRepo.updatePlan(id, patch);
    this.planService.invalidatePlanCache(plan.tier);
    await this.auditService.log(actor, 'plan.update', 'plan', id, { ...data });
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
    await this.adminBillingRepo.deactivateFeaturedPromosOfDiscount(id);
    await this.auditService.log(actor, 'discount.delete', 'discount', id);
  }

  async getFeaturedPromo() {
    const promo = await this.adminBillingRepo.findActiveFeaturedPromo();
    if (!promo) return null;
    return { ...promo, backgroundImage: keyToPublicUrl(promo.backgroundImage) };
  }

  async featurePromo(actor: AdminActor, data: AdminFeaturePromoDTO) {
    const promo = await this.adminBillingRepo.replaceFeaturedPromo(data);
    await this.auditService.log(actor, 'promo.feature', 'featuredPromo', promo.id, { ...data });
    return promo;
  }

  async unfeaturePromo(actor: AdminActor) {
    await this.adminBillingRepo.deactivateFeaturedPromos();
    await this.auditService.log(actor, 'promo.unfeature', 'featuredPromo', 'active');
  }
}
