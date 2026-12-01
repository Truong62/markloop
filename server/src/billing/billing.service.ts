import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Subscription } from 'generated/prisma/client';
import { ActivityService } from 'src/activity/activity.service';
import { PrismaService } from 'src/prisma/prisma.service';
import envConfig from 'src/shared/config';
import {
  BillingEntityType,
  PERSONAL_TIERS,
  PLAN_DEFINITIONS,
  PlanTier,
  SubscriptionStatus,
} from 'src/shared/constants/plan.constants';
import { EmailService } from 'src/shared/service/email.service';
import { InMemoryCacheService } from 'src/shared/service/in-memory-cache.service';
import { keyToPublicUrl } from 'src/storage/object-url';
import { LemonService, type LemonInvoice, type LemonOrder, type LemonSubscription } from './lemon.service';
import { ACTIVE_STATUSES, PlanService } from './plan.service';
import {
  StripeService,
  type StripeEvent,
  type StripeInvoice,
  type StripeSubscription,
} from './stripe.service';

const STATUS_MAP: Record<string, SubscriptionStatus> = {
  active: SubscriptionStatus.ACTIVE,
  trialing: SubscriptionStatus.TRIALING,
  past_due: SubscriptionStatus.PAST_DUE,
  unpaid: SubscriptionStatus.PAST_DUE,
  canceled: SubscriptionStatus.CANCELED,
  incomplete: SubscriptionStatus.INCOMPLETE,
  incomplete_expired: SubscriptionStatus.CANCELED,
};

// Lemon Squeezy status → our SubscriptionStatus.
// NOTE: Lemon "cancelled" = scheduled to cancel BUT still usable until ends_at (cancel at period end) → map ACTIVE
// + cancelAtPeriodEnd=true. Only "expired" (truly ended) maps to CANCELED → drops to Free.
const LEMON_STATUS_MAP: Record<string, SubscriptionStatus> = {
  on_trial: SubscriptionStatus.TRIALING,
  active: SubscriptionStatus.ACTIVE,
  paused: SubscriptionStatus.PAST_DUE,
  past_due: SubscriptionStatus.PAST_DUE,
  unpaid: SubscriptionStatus.PAST_DUE,
  cancelled: SubscriptionStatus.ACTIVE,
  expired: SubscriptionStatus.CANCELED,
};

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly lemon: LemonService,
    private readonly planService: PlanService,
    private readonly activityService: ActivityService,
    private readonly cache: InMemoryCacheService,
    private readonly emailService: EmailService,
  ) {}

  // MRR/ARR are read off currently-active subscriptions and cached for 5 min (admin-analytics.service) —
  // without this, an upgrade/downgrade/webhook-confirmed tier change can show the pre-change number for
  // up to 5 min after admins immediately expect to see it move.
  private invalidateRevenueCache(): void {
    this.cache.invalidate('admin:analytics:revenue');
  }

  async listPlans() {
    const plans = await this.prisma.plan.findMany({
      where: { tier: { in: PERSONAL_TIERS } },
      orderBy: { priceMonthly: 'asc' },
    });
    return {
      data: plans.map((p) => ({
        tier: p.tier,
        name: p.name,
        priceMonthly: p.priceMonthly,
        maxProjects: p.maxProjects,
        maxAiFixesMonthly: p.maxAiFixesMonthly,
        maxStorageBytes: p.maxStorageBytes === null ? null : Number(p.maxStorageBytes),
        maxApiKeys: p.maxApiKeys,
        maxConcurrentWatch: p.maxConcurrentWatch,
        features: p.features,
        personal: PERSONAL_TIERS.includes(p.tier),
      })),
    };
  }

  // Current status + usage for one entity (personal user, or workspace).
  async getSubscription(userId: string, workspaceId?: string) {
    if (workspaceId) await this.assertWorkspaceOwner(workspaceId, userId);
    const ctx = await this.planService.resolveContext(userId, workspaceId);
    const period = PlanService.currentPeriod();

    const [aiFixes, images] = await Promise.all([
      this.usageCount(ctx.entityType, ctx.entityId, 'ai_fixes', period),
      this.usageCount(ctx.entityType, ctx.entityId, 'images', period),
    ]);
    const projects = await this.planService.checkQuota(ctx, 'projects', 0);
    const apiKeys = await this.planService.checkQuota(ctx, 'api_keys', 0);
    const sub = await this.findSubscription(ctx.entityType, ctx.entityId);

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

  private async usageCount(
    entityType: BillingEntityType,
    entityId: string,
    metric: string,
    period: string,
  ): Promise<number> {
    const counter = await this.prisma.usageCounter.findUnique({
      where: { entityType_entityId_metric_period: { entityType, entityId, metric, period } },
    });
    return Number(counter?.count ?? 0);
  }

  // Provider go-live: Lemon takes priority if configured; otherwise Stripe (test mode).
  private get provider(): 'lemon' | 'stripe' | null {
    if (this.lemon.enabled) return 'lemon';
    if (this.stripe.enabled) return 'stripe';
    return null;
  }

  // Resolve the billed entity for a checkout (shared by Stripe + Lemon). Personal plans only (USER).
  private resolveCheckoutEntity(
    userId: string,
    tier: PlanTier,
  ): { entityType: BillingEntityType; entityId: string; seats: number } {
    if (PERSONAL_TIERS.includes(tier) && tier !== PlanTier.FREE) {
      return { entityType: BillingEntityType.USER, entityId: userId, seats: 1 };
    }
    throw new BadRequestException(`Cannot checkout tier ${tier}`);
  }

  async createCheckout(userId: string, tier: PlanTier): Promise<{ url: string }> {
    const provider = this.provider;
    if (!provider) throw new BadRequestException('No payment gateway configured');

    // Block creating a SECOND subscription: if a paid plan is already active → must use change-plan,
    // not buy a new one (avoids 2 parallel subscriptions = double billing).
    const activeSub = await this.findSubscription(BillingEntityType.USER, userId);
    if (activeSub && activeSub.tier !== PlanTier.FREE && ACTIVE_STATUSES.includes(activeSub.status)) {
      throw new BadRequestException(
        'You already have an active plan — use "change plan" instead of buying a new one.',
      );
    }

    const { entityType, entityId, seats } = this.resolveCheckoutEntity(userId, tier);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    const successUrl = `${envConfig.FRONTEND_URL}/settings?tab=billing&checkout=success`;
    const cancelUrl = `${envConfig.FRONTEND_URL}/pricing?checkout=cancel`;
    const custom = { entityType, entityId, tier };

    if (provider === 'lemon') {
      const variantId = this.lemon.variantIdFor(tier);
      if (!variantId)
        throw new BadRequestException(`Tier ${tier} has no Lemon variant configured (LEMON_VARIANT_*)`);
      // Local may lag behind the webhook → ask Lemon directly (source of truth) to close the duplicate-sub window.
      if (user?.email && (await this.lemon.hasLiveSubscription(user.email))) {
        throw new BadRequestException(
          'You already have a plan on Lemon — use "change plan" instead of buying a new one.',
        );
      }
      const url = await this.lemon.createCheckout({
        variantId,
        email: user?.email,
        redirectUrl: successUrl,
        custom,
      });
      return { url };
    }

    const priceId = this.stripe.priceIdFor(tier);
    if (!priceId)
      throw new BadRequestException(`Tier ${tier} has no Stripe price configured (STRIPE_PRICE_*)`);
    // Local may lag behind the webhook → ask Stripe directly (source of truth) to close the duplicate-sub window.
    if (
      await this.stripe.hasLiveSubscription({
        customerId: activeSub?.stripeCustomerId ?? undefined,
        email: user?.email,
      })
    ) {
      throw new BadRequestException(
        'You already have a plan on Stripe — use "change plan" instead of buying a new one.',
      );
    }
    const url = await this.stripe.createCheckoutSession({
      priceId,
      quantity: seats,
      customerId: activeSub?.stripeCustomerId ?? undefined,
      customerEmail: user?.email,
      successUrl,
      cancelUrl,
      metadata: custom,
    });
    return { url };
  }

  async createPortal(userId: string, workspaceId?: string): Promise<{ url: string }> {
    const entityType = workspaceId ? BillingEntityType.WORKSPACE : BillingEntityType.USER;
    const entityId = workspaceId ?? userId;
    if (workspaceId) await this.assertWorkspaceOwner(workspaceId, userId);

    const sub = await this.findSubscription(entityType, entityId);
    if (!sub) throw new NotFoundException('No subscription to manage');

    if (this.provider === 'lemon') {
      if (!sub.stripeSubscriptionId) throw new NotFoundException('No Lemon subscription to manage');
      const url = await this.lemon.getCustomerPortalUrl(sub.stripeSubscriptionId);
      if (!url) throw new ServiceUnavailableException('Could not get the management link from Lemon Squeezy');
      return { url };
    }

    if (!sub.stripeCustomerId) throw new NotFoundException('No subscription to manage');
    const url = await this.stripe.createPortalSession(
      sub.stripeCustomerId,
      `${envConfig.FRONTEND_URL}/settings?tab=billing`,
    );
    return { url };
  }

  // Switch between two paid tiers (Pro↔Max) for the logged-in user. Lemon prorates.
  // Local is updated only AFTER Lemon swaps the variant successfully → no tier upgrade before payment.
  async changePlan(userId: string, tier: PlanTier): Promise<void> {
    if (this.provider !== 'lemon')
      throw new BadRequestException('Changing plan is only supported on Lemon Squeezy');
    if (!PERSONAL_TIERS.includes(tier) || tier === PlanTier.FREE) {
      throw new BadRequestException(`Cannot change to tier ${tier} (cancel the plan to return to Free)`);
    }
    const sub = await this.findSubscription(BillingEntityType.USER, userId);
    if (!sub?.stripeSubscriptionId || !ACTIVE_STATUSES.includes(sub.status)) {
      throw new BadRequestException('No active plan to change — subscribe first.');
    }
    if (sub.tier === tier && !sub.cancelAtPeriodEnd)
      throw new BadRequestException('You are already on this plan.');

    const variantId = this.lemon.variantIdFor(tier);
    if (!variantId) throw new BadRequestException(`Tier ${tier} has no Lemon variant configured.`);

    // If the sub is scheduled to cancel, changing plan means resuming → clear the cancel flag on Lemon first.
    if (sub.cancelAtPeriodEnd) await this.lemon.setCancelled(sub.stripeSubscriptionId, false);
    await this.lemon.updateVariant(sub.stripeSubscriptionId, variantId);

    // Only change tier (optimistic); status is owned by the webhook — don't write ACTIVE ourselves so we don't
    // mask the PAST_DUE/dunning state of an unpaid sub.
    await this.prisma.subscription.update({
      where: { userId },
      data: { tier, cancelAtPeriodEnd: false },
    });
    await this.enforceApiKeyQuota(userId, tier);

    // Lemon bills the prorated difference immediately (captured as a Payment via the
    // subscription_payment_success webhook, billing_reason "updated") — this just tracks who moved
    // tier and in which direction, for the admin "how many users upgraded" view.
    const fromTier = sub.tier;
    const direction =
      PLAN_DEFINITIONS[tier].priceMonthly > PLAN_DEFINITIONS[fromTier].priceMonthly ? 'upgrade' : 'downgrade';
    this.activityService.log(userId, `subscription.${direction}`, { metadata: { from: fromTier, to: tier } });
    this.invalidateRevenueCache();
  }

  // Cancel at period end (DELETE): keep the tier until ends_at, then the subscription_expired webhook drops to Free.
  async cancelSubscription(userId: string): Promise<void> {
    if (this.provider !== 'lemon')
      throw new BadRequestException('Cancelling is only supported on Lemon Squeezy');
    const sub = await this.findSubscription(BillingEntityType.USER, userId);
    if (!sub?.stripeSubscriptionId) throw new NotFoundException('No plan to cancel.');
    if (sub.tier === PlanTier.FREE) throw new BadRequestException('The Free plan does not need cancelling.');
    if (sub.cancelAtPeriodEnd) return;

    await this.lemon.setCancelled(sub.stripeSubscriptionId, true);
    await this.prisma.subscription.update({ where: { userId }, data: { cancelAtPeriodEnd: true } });
  }

  // Provider-side cancel-at-period-end for ANY subscription row (admin cancel + pre-delete cleanup).
  // A DB-only flag would be reverted by the next webhook sync — the provider must be told. No-op when
  // nothing is live on the provider; throws when the provider call fails so callers abort instead of
  // deleting/flagging while the provider keeps charging.
  async cancelSubscriptionAtProvider(
    subscription: Pick<Subscription, 'tier' | 'status' | 'stripeSubscriptionId' | 'cancelAtPeriodEnd'>,
  ): Promise<void> {
    if (!subscription.stripeSubscriptionId) return;
    if (subscription.tier === PlanTier.FREE) return;
    if (!ACTIVE_STATUSES.includes(subscription.status)) return;
    if (subscription.cancelAtPeriodEnd) return;

    if (this.provider === 'lemon') {
      await this.lemon.setCancelled(subscription.stripeSubscriptionId, true);
    } else if (this.provider === 'stripe') {
      await this.stripe.cancelAtPeriodEnd(subscription.stripeSubscriptionId);
    } else {
      throw new ServiceUnavailableException('No payment gateway configured to cancel this subscription');
    }
  }

  // Pre-delete hook for admin user/workspace removal: cancel the entity's live provider subscription BEFORE
  // the cascade delete orphans it (the provider would keep charging a subscription we no longer track).
  async cancelEntitySubscriptionAtProvider(entityType: BillingEntityType, entityId: string): Promise<void> {
    const sub = await this.findSubscription(entityType, entityId);
    if (sub) await this.cancelSubscriptionAtProvider(sub);
  }

  // Undo the scheduled cancel (resume) while still within the paid period.
  async resumeSubscription(userId: string): Promise<void> {
    if (this.provider !== 'lemon')
      throw new BadRequestException('Resuming is only supported on Lemon Squeezy');
    const sub = await this.findSubscription(BillingEntityType.USER, userId);
    if (!sub?.stripeSubscriptionId) throw new NotFoundException('No plan to resume.');
    if (!sub.cancelAtPeriodEnd) return;

    await this.lemon.setCancelled(sub.stripeSubscriptionId, false);
    await this.prisma.subscription.update({ where: { userId }, data: { cancelAtPeriodEnd: false } });
  }

  async handleWebhook(payload: Buffer, signature: string): Promise<void> {
    let event: StripeEvent;
    try {
      event = this.stripe.constructEvent(payload, signature);
    } catch (error) {
      // Missing webhook secret keeps its 503; a bad/forged signature is the CALLER's fault → 400, not a 500.
      if (error instanceof ServiceUnavailableException) throw error;
      throw new BadRequestException('Invalid Stripe webhook signature');
    }

    // Stripe retries and can deliver duplicates → skip an event id we've already applied.
    if (!(await this.markEventProcessed('stripe', event.id))) return;

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        if (session.subscription) {
          const sub = await this.stripe.getSubscription(session.subscription as string);
          await this.syncFromStripe(sub, session.customer as string);
        }
        break;
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const sub = event.data.object;
        await this.syncFromStripe(sub, sub.customer as string);
        break;
      }
      case 'invoice.payment_succeeded':
      case 'invoice.payment_failed': {
        await this.recordStripeInvoice(
          event.data.object,
          event.type === 'invoice.payment_succeeded' ? 'paid' : 'failed',
        );
        break;
      }
      default:
        break;
    }
  }

  // Stripe SDK ≥18 dropped the flat invoice.subscription; the id now lives under parent.subscription_details
  // (or on a line item). Read it defensively so a future shape change degrades to "skip", not a crash.
  private extractInvoiceSubscriptionId(invoice: StripeInvoice): string | null {
    const inv = invoice as unknown as {
      subscription?: string | { id?: string };
      parent?: { subscription_details?: { subscription?: string | { id?: string } } };
    };
    const candidate = inv.subscription ?? inv.parent?.subscription_details?.subscription;
    if (typeof candidate === 'string') return candidate;
    if (candidate && typeof candidate.id === 'string') return candidate.id;
    return null;
  }

  // Persist a Stripe invoice as a Payment row. Idempotent via Payment's (provider, externalId) unique key.
  // The billed entity is resolved from the local subscription synced earlier from subscription.* events.
  private async recordStripeInvoice(invoice: StripeInvoice, status: 'paid' | 'failed'): Promise<void> {
    const subscriptionId = this.extractInvoiceSubscriptionId(invoice);
    if (!subscriptionId) return; // one-off invoices aren't tied to a plan → skip.

    const subscription = await this.prisma.subscription.findFirst({
      where: { stripeSubscriptionId: subscriptionId },
      select: { entityType: true, userId: true, workspaceId: true, tier: true },
    });
    if (!subscription) return;

    const line = invoice.lines?.data?.[0];
    try {
      await this.prisma.payment.create({
        data: {
          provider: 'stripe',
          externalId: invoice.id,
          entityType: subscription.entityType,
          entityId: subscription.workspaceId ?? subscription.userId ?? '',
          tier: subscription.tier,
          amount: invoice.amount_paid ?? invoice.amount_due ?? 0,
          currency: invoice.currency ?? 'usd',
          status,
          periodStart: line?.period?.start ? new Date(line.period.start * 1000) : null,
          periodEnd: line?.period?.end ? new Date(line.period.end * 1000) : null,
        },
      });
    } catch {
      // Unique-constraint violation → this invoice was already recorded (webhook retry).
    }
  }

  // Record a provider event id; returns false if it was already processed (idempotency short-circuit).
  private async markEventProcessed(provider: 'stripe' | 'lemon', eventId: string): Promise<boolean> {
    try {
      await this.prisma.webhookEvent.create({ data: { id: eventId, provider } });
      return true;
    } catch {
      // Unique-constraint violation → already seen.
      return false;
    }
  }

  // Lemon Squeezy webhook. Returns false if the signature is invalid (caller returns 400). Idempotent.
  async handleLemonWebhook(payload: Buffer, signature: string | undefined): Promise<boolean> {
    if (!this.lemon.verifySignature(payload, signature)) return false;

    const json: unknown = JSON.parse(payload.toString('utf8'));
    const event = this.lemon.eventName(json);

    if (event === 'order_created') {
      const order = this.lemon.parseOrder(json);
      if (order) await this.recordLemonOrder(order);
      return true;
    }

    if (event === 'subscription_payment_success' || event === 'subscription_payment_failed') {
      const invoice = this.lemon.parseInvoice(json);
      if (invoice)
        await this.recordLemonInvoice(invoice, event === 'subscription_payment_success' ? 'paid' : 'failed');
      return true;
    }

    if (!event || !event.startsWith('subscription_')) return true; // other events → skip, still 200.

    const sub = this.lemon.parseSubscription(json);
    if (sub) await this.syncFromLemon(sub);
    return true;
  }

  // Persist a Lemon order as a Payment row. Entity comes from the checkout custom_data; idempotent on orderId.
  private async recordLemonOrder(order: LemonOrder): Promise<void> {
    const entityType = order.custom.entityType as BillingEntityType | undefined;
    const entityId = order.custom.entityId;
    const tier = order.custom.tier as PlanTier | undefined;
    if (!entityType || !entityId) return;

    try {
      await this.prisma.payment.create({
        data: {
          provider: 'lemon',
          externalId: order.orderId,
          entityType,
          entityId,
          tier: tier ?? null,
          amount: order.total,
          currency: order.currency,
          status: order.status === 'paid' || order.status === 'refunded' ? order.status : 'paid',
        },
      });
    } catch {
      // Unique-constraint violation → order already recorded (webhook retry).
    }
  }

  // Renewals AND the immediate prorated charge from a mid-cycle Pro↔Max change land here. billing_reason
  // "initial" is skipped — that first charge is already recorded via order_created, and recording it again
  // here would double-count revenue (order + invoice both fire for the very first payment).
  private async recordLemonInvoice(invoice: LemonInvoice, status: 'paid' | 'failed'): Promise<void> {
    if (invoice.billingReason === 'initial') return;

    const subscription = await this.prisma.subscription.findFirst({
      where: { stripeSubscriptionId: invoice.subscriptionId },
      select: { entityType: true, userId: true, workspaceId: true, tier: true },
    });
    if (!subscription) return;

    try {
      await this.prisma.payment.create({
        data: {
          provider: 'lemon',
          externalId: invoice.invoiceId,
          entityType: subscription.entityType,
          entityId: subscription.workspaceId ?? subscription.userId ?? '',
          tier: subscription.tier,
          amount: invoice.total,
          currency: invoice.currency,
          status,
        },
      });
    } catch {
      // Unique-constraint violation → invoice already recorded (webhook retry).
    }
  }

  // Used by the reconciliation cron: ask Lemon for the real status of a sub, then re-sync. Returns true if Lemon
  // reports it expired (or 404 = gone) → caller drops to Free; false if access is still valid (renew/active).
  // Transient errors (5xx/429/network) are thrown out so the caller skips them, NOT misread as expired.
  async reconcileLemonSubscription(subscriptionId: string): Promise<boolean> {
    const sub = await this.lemon.fetchSubscription(subscriptionId);
    if (!sub) {
      // 404: Lemon no longer has the record → force status expired so syncFromLemon drops to Free (no variant to map).
      await this.syncFromLemon({
        subscriptionId,
        customerId: '',
        status: 'expired',
        variantId: '',
        renewsAt: null,
        endsAt: null,
        cancelled: false,
        custom: {},
      });
      return true;
    }
    await this.syncFromLemon(sub);
    return sub.status === 'expired';
  }

  // Lemon is the source of truth. Reuses the stripeCustomerId/stripeSubscriptionId columns as the provider id.
  private async syncFromLemon(sub: LemonSubscription): Promise<void> {
    let entityType = sub.custom.entityType as BillingEntityType | undefined;
    let entityId: string | undefined = sub.custom.entityId;

    // Fallback: webhook missing custom_data → look up the entity from the existing record by subscriptionId
    // (verified that webhooks always include custom_data, but keep this branch so a tier never gets "stuck" on expiry).
    if (!entityType || !entityId) {
      const existing = await this.prisma.subscription.findUnique({
        where: { stripeSubscriptionId: sub.subscriptionId },
      });
      if (!existing) return;
      entityType = existing.entityType;
      entityId = existing.userId ?? existing.workspaceId ?? undefined;
    }
    if (!entityType || !entityId) return;

    // Tier comes FROM variant_id (reflects the current plan after a change). custom_data.tier is the OLD value
    // from the initial checkout and does NOT update with the new plan → must not be used as the tier source.
    const tier = this.lemon.tierForVariant(sub.variantId) ?? (sub.custom.tier as PlanTier | undefined);
    const status = LEMON_STATUS_MAP[sub.status] ?? SubscriptionStatus.INCOMPLETE;

    // On expiry (CANCELED) we always drop to Free regardless of the old tier → no need to resolve a tier. Other
    // statuses missing a tier mean an unknown/unmappable variant → skip to avoid writing the wrong tier.
    if (!tier && status !== SubscriptionStatus.CANCELED) return;
    const effectiveTier = status === SubscriptionStatus.CANCELED ? PlanTier.FREE : (tier as PlanTier);
    const periodEnd = sub.renewsAt ? new Date(sub.renewsAt) : sub.endsAt ? new Date(sub.endsAt) : null;

    const data = {
      entityType,
      tier: effectiveTier,
      status,
      seats: 1,
      stripeCustomerId: sub.customerId || null,
      stripeSubscriptionId: sub.subscriptionId,
      currentPeriodEnd: periodEnd,
      cancelAtPeriodEnd: sub.cancelled,
    };

    // Prevent a stale/late webhook from overwriting the NEW sub: if the entity already has a DIFFERENT active sub
    // (user cancelled then bought a new one), the old sub's event must be ignored — otherwise it drops to Free + wrongly deletes API keys.
    const current = await this.findSubscription(entityType, entityId);
    if (
      current?.stripeSubscriptionId &&
      current.stripeSubscriptionId !== sub.subscriptionId &&
      ACTIVE_STATUSES.includes(current.status)
    ) {
      return;
    }

    const where =
      entityType === BillingEntityType.WORKSPACE ? { workspaceId: entityId } : { userId: entityId };

    await this.prisma.subscription.upsert({
      where,
      create: {
        ...data,
        ...(entityType === BillingEntityType.WORKSPACE ? { workspaceId: entityId } : { userId: entityId }),
      },
      update: data,
    });
    this.invalidateRevenueCache();

    // Enforce the API key limit when the tier drops (downgrade / expired→Free). Skip the unclear state (INCOMPLETE)
    // so we don't permanently delete keys because of a transient/unmappable webhook.
    if (entityType === BillingEntityType.USER && status !== SubscriptionStatus.INCOMPLETE) {
      await this.enforceApiKeyQuota(entityId, effectiveTier);
    }
  }

  // Stripe is the source of truth — overwrites the local record from the subscription object. Idempotent.
  private async syncFromStripe(sub: StripeSubscription, customerId: string): Promise<void> {
    const metadata = sub.metadata ?? {};
    const entityType = metadata.entityType as BillingEntityType | undefined;
    const entityId = metadata.entityId;
    const tier = metadata.tier as PlanTier | undefined;
    if (!entityType || !entityId || !tier) return;

    const status =
      STATUS_MAP[sub.status] ??
      (sub.status === 'canceled' ? SubscriptionStatus.CANCELED : SubscriptionStatus.INCOMPLETE);

    const effectiveTier = status === SubscriptionStatus.CANCELED ? PlanTier.FREE : tier;
    const item = sub.items.data[0];
    const periodEnd = item?.current_period_end ? new Date(item.current_period_end * 1000) : null;

    // Ignore a stale/out-of-order event for an OLD subscription when the entity already has a DIFFERENT active
    // sub (cancelled then re-subscribed). Stripe doesn't guarantee ordering, so a late deleted/updated for the
    // old sub must not downgrade the new one. Mirrors the guard in syncFromLemon.
    const current = await this.findSubscription(entityType, entityId);
    if (
      current?.stripeSubscriptionId &&
      current.stripeSubscriptionId !== sub.id &&
      ACTIVE_STATUSES.includes(current.status)
    ) {
      return;
    }

    const data = {
      entityType,
      tier: effectiveTier,
      status,
      seats: item?.quantity ?? 1,
      stripeCustomerId: customerId,
      stripeSubscriptionId: sub.id,
      currentPeriodEnd: periodEnd,
      cancelAtPeriodEnd: sub.cancel_at_period_end ?? false,
    };

    const where =
      entityType === BillingEntityType.WORKSPACE ? { workspaceId: entityId } : { userId: entityId };

    await this.prisma.subscription.upsert({
      where,
      create: {
        ...data,
        ...(entityType === BillingEntityType.WORKSPACE ? { workspaceId: entityId } : { userId: entityId }),
      },
      update: data,
    });
    this.invalidateRevenueCache();
  }

  // On a tier downgrade: revoke API keys over the limit (keep the newest). Projects/storage are intentionally
  // left untouched (don't delete user data) — only block new creation via the quota gate; API keys must be enforced because verify() doesn't re-check the tier.
  private async enforceApiKeyQuota(userId: string, tier: PlanTier): Promise<void> {
    const limit = PLAN_DEFINITIONS[tier].maxApiKeys;
    if (limit === null) return; // unlimited
    const keys = await this.prisma.apiKey.findMany({
      where: { ownerId: userId },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    if (keys.length <= limit) return;
    const excessIds = keys.slice(limit).map((k) => k.id);
    await this.prisma.apiKey.deleteMany({ where: { id: { in: excessIds } } });
  }

  private findSubscription(entityType: BillingEntityType, entityId: string) {
    return entityType === BillingEntityType.WORKSPACE
      ? this.prisma.subscription.findUnique({ where: { workspaceId: entityId } })
      : this.prisma.subscription.findUnique({ where: { userId: entityId } });
  }

  private async assertWorkspaceOwner(workspaceId: string, userId: string): Promise<void> {
    const workspace = await this.prisma.workspace.findUnique({ where: { id: workspaceId } });
    if (!workspace) throw new NotFoundException('Workspace not found');
    if (workspace.ownerId !== userId) {
      throw new ForbiddenException('Only the workspace owner can manage billing');
    }
  }

  // Only shown to users who've never left Free — once claimed (or once they upgrade) the banner is gone for good.
  async getPromo(userId: string) {
    const promo = await this.prisma.featuredPromo.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!promo) return null;

    const sub = await this.findSubscription(BillingEntityType.USER, userId);
    if (sub && sub.tier !== PlanTier.FREE) return null;

    const claimed = await this.prisma.promoClaim.findUnique({
      where: { userId_promoId: { userId, promoId: promo.id } },
    });
    if (claimed) return null;

    return {
      title: promo.title,
      message: promo.message,
      backgroundImage: keyToPublicUrl(promo.backgroundImage),
    };
  }

  async claimPromo(userId: string): Promise<{ ok: true }> {
    const promo = await this.prisma.featuredPromo.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!promo) throw new BadRequestException('No active promo');

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    // The discount may have been deleted directly on Lemon (outside our admin flow), leaving isActive stale —
    // verify it's still live before emailing a dead code. Only checked here (rare action), not on every getPromo.
    const discounts = await this.lemon.listDiscounts();
    if (!discounts.some((d) => d.id === promo.lemonDiscountId)) {
      await this.prisma.featuredPromo.update({ where: { id: promo.id }, data: { isActive: false } });
      throw new BadRequestException('This promo is no longer available');
    }

    // Unique constraint double-guards against a double-click racing two claims through.
    try {
      await this.prisma.promoClaim.create({ data: { userId, promoId: promo.id } });
    } catch {
      throw new BadRequestException('Promo already claimed');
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
