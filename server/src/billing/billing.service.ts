import { Injectable } from '@nestjs/common';
import type { Subscription } from 'generated/prisma/client';
import { ActivityService } from 'src/activity/activity.service';
import envConfig from 'src/shared/config';
import {
  BillingEntityType,
  PERSONAL_PLAN_SEATS,
  PERSONAL_TIERS,
  PLAN_DEFINITIONS,
  PlanTier,
} from 'src/shared/constants/plan.constants';
import { SharedUserRepository } from 'src/shared/repository/sharedUser.repo';
import { EmailService } from 'src/shared/service/email.service';
import { InMemoryCacheService } from 'src/shared/service/in-memory-cache.service';
import { keyToPublicUrl } from 'src/storage/object-url';
import { BillingWebhookService, REVENUE_CACHE_PREFIX } from './billing-webhook.service';
import {
  ActivePlanExistsException,
  AlreadyOnPlanException,
  BillingOwnerRequiredException,
  BillingUserNotFoundException,
  BillingWorkspaceNotFoundException,
  CancelUnsupportedException,
  cannotChangeToTierException,
  cannotCheckoutTierException,
  ChangePlanUnsupportedException,
  FreePlanNotCancellableException,
  lemonCheckoutVariantMissingException,
  LemonPlanExistsException,
  LemonPortalUnavailableException,
  lemonVariantMissingException,
  NoActivePlanToChangeException,
  NoActivePromoException,
  NoGatewayToCancelException,
  NoLemonSubscriptionToManageException,
  NoPaymentGatewayException,
  NoPlanToCancelException,
  NoPlanToResumeException,
  NoSubscriptionToManageException,
  PromoAlreadyClaimedException,
  PromoUnavailableException,
  ResumeUnsupportedException,
  StripePlanExistsException,
  stripePriceMissingException,
} from './billing.error';
import { BillingRepository, type BillingProvider } from './billing.repo';
import { LemonService } from './lemon.service';
import { ACTIVE_STATUSES, PlanService } from './plan.service';
import { StripeService } from './stripe.service';

const CHECKOUT_SUCCESS_URL = `${envConfig.FRONTEND_URL}/settings?tab=billing&checkout=success`;
const CHECKOUT_CANCEL_URL = `${envConfig.FRONTEND_URL}/pricing?checkout=cancel`;
const BILLING_SETTINGS_URL = `${envConfig.FRONTEND_URL}/settings?tab=billing`;

type CheckoutMetadata = { entityType: BillingEntityType; entityId: string; tier: PlanTier };

@Injectable()
export class BillingService {
  constructor(
    private readonly billingRepository: BillingRepository,
    private readonly sharedUserRepository: SharedUserRepository,
    private readonly stripe: StripeService,
    private readonly lemon: LemonService,
    private readonly planService: PlanService,
    private readonly billingWebhookService: BillingWebhookService,
    private readonly activityService: ActivityService,
    private readonly cache: InMemoryCacheService,
    private readonly emailService: EmailService,
  ) {}

  private invalidateRevenueCache(): void {
    this.cache.invalidate(REVENUE_CACHE_PREFIX);
  }

  async listPlans() {
    const plans = await this.billingRepository.findPlansByTiers(PERSONAL_TIERS);
    return {
      data: plans.map((plan) => ({
        tier: plan.tier,
        name: plan.name,
        priceMonthly: plan.priceMonthly,
        maxProjects: plan.maxProjects,
        maxAiFixesMonthly: plan.maxAiFixesMonthly,
        maxStorageBytes: plan.maxStorageBytes === null ? null : Number(plan.maxStorageBytes),
        maxApiKeys: plan.maxApiKeys,
        maxConcurrentWatch: plan.maxConcurrentWatch,
        features: plan.features,
        personal: true,
      })),
    };
  }

  async getSubscription(userId: string, workspaceId?: string) {
    if (workspaceId) await this.assertWorkspaceOwner(workspaceId, userId);
    const ctx = await this.planService.resolveContext(userId, workspaceId);
    const period = PlanService.currentPeriod();
    const { entityType, entityId } = ctx;

    const [aiFixes, images] = await Promise.all([
      this.billingRepository.findUsageCount({ entityType, entityId, metric: 'ai_fixes', period }),
      this.billingRepository.findUsageCount({ entityType, entityId, metric: 'images', period }),
    ]);
    const projects = await this.planService.checkQuota(ctx, 'projects', 0);
    const apiKeys = await this.planService.checkQuota(ctx, 'api_keys', 0);
    const sub = await this.billingRepository.findSubscriptionByEntity(entityType, entityId);

    return {
      tier: ctx.tier,
      status: ctx.status,
      seats: ctx.seats,
      cancelAtPeriodEnd: sub?.cancelAtPeriodEnd ?? false,
      currentPeriodEnd: sub?.currentPeriodEnd ?? null,
      features: ctx.plan.features,
      usage: {
        aiFixes: { used: aiFixes, limit: ctx.plan.maxAiFixesMonthly },
        images: { used: images, limit: null },
        projects: { used: projects.used, limit: projects.limit },
        apiKeys: { used: apiKeys.used, limit: apiKeys.limit },
      },
    };
  }

  private get provider(): BillingProvider | null {
    if (this.lemon.isEnabled) return 'lemon';
    if (this.stripe.isEnabled) return 'stripe';
    return null;
  }

  async createCheckout(userId: string, tier: PlanTier): Promise<{ url: string }> {
    const provider = this.provider;
    if (!provider) throw NoPaymentGatewayException;

    const activeSubscription = await this.billingRepository.findSubscriptionByEntity(
      BillingEntityType.USER,
      userId,
    );
    if (
      activeSubscription &&
      activeSubscription.tier !== PlanTier.FREE &&
      ACTIVE_STATUSES.includes(activeSubscription.status)
    ) {
      throw ActivePlanExistsException;
    }
    if (!PERSONAL_TIERS.includes(tier) || tier === PlanTier.FREE) throw cannotCheckoutTierException(tier);

    const user = await this.sharedUserRepository.findUnique({ id: userId });
    const metadata: CheckoutMetadata = { entityType: BillingEntityType.USER, entityId: userId, tier };

    if (provider === 'lemon') return this.createLemonCheckout(metadata, user?.email);
    return this.createStripeCheckout(
      metadata,
      user?.email,
      activeSubscription?.stripeCustomerId ?? undefined,
    );
  }

  private async createLemonCheckout(
    metadata: CheckoutMetadata,
    email: string | undefined,
  ): Promise<{ url: string }> {
    const variantId = this.lemon.variantIdFor(metadata.tier);
    if (!variantId) throw lemonCheckoutVariantMissingException(metadata.tier);
    if (email && (await this.lemon.hasLiveSubscription(email))) throw LemonPlanExistsException;

    const url = await this.lemon.createCheckout({
      variantId,
      email,
      redirectUrl: CHECKOUT_SUCCESS_URL,
      custom: metadata,
    });
    return { url };
  }

  private async createStripeCheckout(
    metadata: CheckoutMetadata,
    email: string | undefined,
    customerId: string | undefined,
  ): Promise<{ url: string }> {
    const priceId = this.stripe.priceIdFor(metadata.tier);
    if (!priceId) throw stripePriceMissingException(metadata.tier);
    if (await this.stripe.hasLiveSubscription({ customerId, email })) throw StripePlanExistsException;

    const url = await this.stripe.createCheckoutSession({
      priceId,
      quantity: PERSONAL_PLAN_SEATS,
      customerId,
      customerEmail: email,
      successUrl: CHECKOUT_SUCCESS_URL,
      cancelUrl: CHECKOUT_CANCEL_URL,
      metadata,
    });
    return { url };
  }

  async createPortal(userId: string, workspaceId?: string): Promise<{ url: string }> {
    const entityType = workspaceId ? BillingEntityType.WORKSPACE : BillingEntityType.USER;
    const entityId = workspaceId ?? userId;
    if (workspaceId) await this.assertWorkspaceOwner(workspaceId, userId);

    const sub = await this.billingRepository.findSubscriptionByEntity(entityType, entityId);
    if (!sub) throw NoSubscriptionToManageException;

    if (this.provider === 'lemon') {
      if (!sub.stripeSubscriptionId) throw NoLemonSubscriptionToManageException;
      const url = await this.lemon.getCustomerPortalUrl(sub.stripeSubscriptionId);
      if (!url) throw LemonPortalUnavailableException;
      return { url };
    }

    if (!sub.stripeCustomerId) throw NoSubscriptionToManageException;
    const url = await this.stripe.createPortalSession(sub.stripeCustomerId, BILLING_SETTINGS_URL);
    return { url };
  }

  async changePlan(userId: string, tier: PlanTier): Promise<void> {
    if (this.provider !== 'lemon') throw ChangePlanUnsupportedException;
    if (!PERSONAL_TIERS.includes(tier) || tier === PlanTier.FREE) throw cannotChangeToTierException(tier);
    const sub = await this.billingRepository.findSubscriptionByEntity(BillingEntityType.USER, userId);
    if (!sub?.stripeSubscriptionId || !ACTIVE_STATUSES.includes(sub.status)) {
      throw NoActivePlanToChangeException;
    }
    if (sub.tier === tier && !sub.cancelAtPeriodEnd) throw AlreadyOnPlanException;

    const variantId = this.lemon.variantIdFor(tier);
    if (!variantId) throw lemonVariantMissingException(tier);

    if (sub.cancelAtPeriodEnd) await this.lemon.resume(sub.stripeSubscriptionId);
    await this.lemon.updateVariant(sub.stripeSubscriptionId, variantId);

    await this.billingRepository.updateUserSubscription(userId, { tier, cancelAtPeriodEnd: false });
    await this.billingWebhookService.enforceApiKeyQuota(userId, tier);

    const fromTier = sub.tier;
    const direction =
      PLAN_DEFINITIONS[tier].priceMonthly > PLAN_DEFINITIONS[fromTier].priceMonthly ? 'upgrade' : 'downgrade';
    await this.activityService.log(userId, `subscription.${direction}`, {
      metadata: { from: fromTier, to: tier },
    });
    this.invalidateRevenueCache();
  }

  async cancelSubscription(userId: string): Promise<void> {
    if (this.provider !== 'lemon') throw CancelUnsupportedException;
    const sub = await this.billingRepository.findSubscriptionByEntity(BillingEntityType.USER, userId);
    if (!sub?.stripeSubscriptionId) throw NoPlanToCancelException;
    if (sub.tier === PlanTier.FREE) throw FreePlanNotCancellableException;
    if (sub.cancelAtPeriodEnd) return;

    await this.lemon.cancelAtPeriodEnd(sub.stripeSubscriptionId);
    await this.billingRepository.updateUserSubscription(userId, { cancelAtPeriodEnd: true });
  }

  async cancelSubscriptionAtProvider(
    subscription: Pick<Subscription, 'tier' | 'status' | 'stripeSubscriptionId' | 'cancelAtPeriodEnd'>,
  ): Promise<void> {
    if (!subscription.stripeSubscriptionId) return;
    if (subscription.tier === PlanTier.FREE) return;
    if (!ACTIVE_STATUSES.includes(subscription.status)) return;
    if (subscription.cancelAtPeriodEnd) return;

    const provider = this.provider;
    if (!provider) throw NoGatewayToCancelException;
    const gateway = provider === 'lemon' ? this.lemon : this.stripe;
    await gateway.cancelAtPeriodEnd(subscription.stripeSubscriptionId);
  }

  async cancelEntitySubscriptionAtProvider(entityType: BillingEntityType, entityId: string): Promise<void> {
    const sub = await this.billingRepository.findSubscriptionByEntity(entityType, entityId);
    if (sub) await this.cancelSubscriptionAtProvider(sub);
  }

  async resumeSubscription(userId: string): Promise<void> {
    if (this.provider !== 'lemon') throw ResumeUnsupportedException;
    const sub = await this.billingRepository.findSubscriptionByEntity(BillingEntityType.USER, userId);
    if (!sub?.stripeSubscriptionId) throw NoPlanToResumeException;
    if (!sub.cancelAtPeriodEnd) return;

    await this.lemon.resume(sub.stripeSubscriptionId);
    await this.billingRepository.updateUserSubscription(userId, { cancelAtPeriodEnd: false });
  }

  private async assertWorkspaceOwner(workspaceId: string, userId: string): Promise<void> {
    const workspace = await this.billingRepository.findWorkspaceById(workspaceId);
    if (!workspace) throw BillingWorkspaceNotFoundException;
    if (workspace.ownerId !== userId) throw BillingOwnerRequiredException;
  }

  async getPromo(userId: string) {
    const promo = await this.billingRepository.findActivePromo();
    if (!promo) return null;

    const sub = await this.billingRepository.findSubscriptionByEntity(BillingEntityType.USER, userId);
    if (sub && sub.tier !== PlanTier.FREE) return null;

    const claimed = await this.billingRepository.findPromoClaim(userId, promo.id);
    if (claimed) return null;

    return {
      title: promo.title,
      message: promo.message,
      backgroundImage: keyToPublicUrl(promo.backgroundImage),
    };
  }

  async claimPromo(userId: string): Promise<{ ok: true }> {
    const promo = await this.billingRepository.findActivePromo();
    if (!promo) throw NoActivePromoException;

    const user = await this.sharedUserRepository.findUnique({ id: userId });
    if (!user) throw BillingUserNotFoundException;

    const discounts = await this.lemon.listDiscounts();
    if (!discounts.some((discount) => discount.id === promo.lemonDiscountId)) {
      await this.billingRepository.deactivatePromo(promo.id);
      throw PromoUnavailableException;
    }

    try {
      await this.billingRepository.createPromoClaim(userId, promo.id);
    } catch {
      throw PromoAlreadyClaimedException;
    }

    await this.emailService.sendPromoCode({
      email: user.email,
      code: promo.code,
      title: promo.title,
      message: promo.message,
    });
    return { ok: true };
  }
}
