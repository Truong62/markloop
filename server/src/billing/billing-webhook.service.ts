import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { Subscription } from 'generated/prisma/client';
import {
  BillingEntityType,
  PERSONAL_PLAN_SEATS,
  PLAN_DEFINITIONS,
  PlanTier,
  SubscriptionStatus,
} from 'src/shared/constants/plan.constants';
import { InMemoryCacheService } from 'src/shared/service/in-memory-cache.service';
import { InvalidLemonSignatureException, InvalidStripeSignatureException } from './billing.error';
import { BillingRepository } from './billing.repo';
import {
  LEMON_STATUS_EXPIRED,
  LemonService,
  type LemonInvoice,
  type LemonOrder,
  type LemonSubscription,
} from './lemon.service';
import { ACTIVE_STATUSES } from './plan.service';
import {
  StripeService,
  type StripeEvent,
  type StripeInvoice,
  type StripeSubscription,
} from './stripe.service';

export const REVENUE_CACHE_PREFIX = 'admin:analytics:revenue';

const STRIPE_STATUS_MAP: Record<string, SubscriptionStatus> = {
  active: SubscriptionStatus.ACTIVE,
  trialing: SubscriptionStatus.TRIALING,
  past_due: SubscriptionStatus.PAST_DUE,
  unpaid: SubscriptionStatus.PAST_DUE,
  canceled: SubscriptionStatus.CANCELED,
  incomplete: SubscriptionStatus.INCOMPLETE,
  incomplete_expired: SubscriptionStatus.CANCELED,
};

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
export class BillingWebhookService {
  constructor(
    private readonly billingRepository: BillingRepository,
    private readonly stripe: StripeService,
    private readonly lemon: LemonService,
    private readonly cache: InMemoryCacheService,
  ) {}

  async handleStripeWebhook(payload: Buffer, signature: string): Promise<void> {
    let event: StripeEvent;
    try {
      event = this.stripe.constructEvent(payload, signature);
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw InvalidStripeSignatureException;
    }

    if (!(await this.markStripeEventProcessed(event.id))) return;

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

  private async recordStripeInvoice(invoice: StripeInvoice, status: 'paid' | 'failed'): Promise<void> {
    const subscriptionId = this.stripe.extractInvoiceSubscriptionId(invoice);
    if (!subscriptionId) return;

    const subscription = await this.billingRepository.findSubscriptionOwnerByProviderId(subscriptionId);
    if (!subscription) return;

    const line = invoice.lines?.data?.[0];
    try {
      await this.billingRepository.createPayment({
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
      });
    } catch {
      return;
    }
  }

  private async markStripeEventProcessed(eventId: string): Promise<boolean> {
    try {
      await this.billingRepository.createWebhookEvent(eventId, 'stripe');
      return true;
    } catch {
      return false;
    }
  }

  async handleLemonWebhook(payload: Buffer, signature: string | undefined): Promise<void> {
    if (!this.lemon.verifySignature(payload, signature)) throw InvalidLemonSignatureException;

    const json: unknown = JSON.parse(payload.toString('utf8'));
    const event = this.lemon.eventName(json);

    if (event === 'order_created') {
      const order = this.lemon.parseOrder(json);
      if (order) await this.recordLemonOrder(order);
      return;
    }

    if (event === 'subscription_payment_success' || event === 'subscription_payment_failed') {
      const invoice = this.lemon.parseInvoice(json);
      if (invoice)
        await this.recordLemonInvoice(invoice, event === 'subscription_payment_success' ? 'paid' : 'failed');
      return;
    }

    if (!event || !event.startsWith('subscription_')) return;

    const sub = this.lemon.parseSubscription(json);
    if (sub) await this.syncFromLemon(sub);
  }

  private async recordLemonOrder(order: LemonOrder): Promise<void> {
    const entityType = order.custom.entityType as BillingEntityType | undefined;
    const entityId = order.custom.entityId;
    const tier = order.custom.tier as PlanTier | undefined;
    if (!entityType || !entityId) return;

    try {
      await this.billingRepository.createPayment({
        provider: 'lemon',
        externalId: order.orderId,
        entityType,
        entityId,
        tier: tier ?? null,
        amount: order.total,
        currency: order.currency,
        status: order.status === 'paid' || order.status === 'refunded' ? order.status : 'paid',
      });
    } catch {
      return;
    }
  }

  private async recordLemonInvoice(invoice: LemonInvoice, status: 'paid' | 'failed'): Promise<void> {
    if (invoice.billingReason === 'initial') return;

    const subscription = await this.billingRepository.findSubscriptionOwnerByProviderId(
      invoice.subscriptionId,
    );
    if (!subscription) return;

    try {
      await this.billingRepository.createPayment({
        provider: 'lemon',
        externalId: invoice.invoiceId,
        entityType: subscription.entityType,
        entityId: subscription.workspaceId ?? subscription.userId ?? '',
        tier: subscription.tier,
        amount: invoice.total,
        currency: invoice.currency,
        status,
      });
    } catch {
      return;
    }
  }

  async reconcileLemonSubscription(subscriptionId: string): Promise<boolean> {
    const sub = await this.lemon.fetchSubscription(subscriptionId);
    if (!sub) {
      await this.syncFromLemon({
        subscriptionId,
        customerId: '',
        status: LEMON_STATUS_EXPIRED,
        variantId: '',
        renewsAt: null,
        endsAt: null,
        cancelled: false,
        custom: {},
      });
      return true;
    }
    await this.syncFromLemon(sub);
    return sub.status === LEMON_STATUS_EXPIRED;
  }

  private async resolveLemonEntity(
    sub: LemonSubscription,
  ): Promise<{ entityType: BillingEntityType; entityId: string } | null> {
    const entityType = sub.custom.entityType as BillingEntityType | undefined;
    const entityId = sub.custom.entityId;
    if (entityType && entityId) return { entityType, entityId };

    const existing = await this.billingRepository.findSubscriptionByProviderId(sub.subscriptionId);
    const existingEntityId = existing?.userId ?? existing?.workspaceId;
    if (!existing || !existingEntityId) return null;
    return { entityType: existing.entityType, entityId: existingEntityId };
  }

  private isSupersededByActiveSubscription(
    current: Pick<Subscription, 'stripeSubscriptionId' | 'status'> | null,
    incomingProviderSubscriptionId: string,
  ): boolean {
    return (
      !!current?.stripeSubscriptionId &&
      current.stripeSubscriptionId !== incomingProviderSubscriptionId &&
      ACTIVE_STATUSES.includes(current.status)
    );
  }

  private async syncFromLemon(sub: LemonSubscription): Promise<void> {
    const entity = await this.resolveLemonEntity(sub);
    if (!entity) return;
    const { entityType, entityId } = entity;

    const tier = this.lemon.tierForVariant(sub.variantId) ?? (sub.custom.tier as PlanTier | undefined);
    const status = LEMON_STATUS_MAP[sub.status] ?? SubscriptionStatus.INCOMPLETE;
    if (!tier && status !== SubscriptionStatus.CANCELED) return;
    const effectiveTier = status === SubscriptionStatus.CANCELED ? PlanTier.FREE : (tier as PlanTier);
    const periodEnd = sub.renewsAt ? new Date(sub.renewsAt) : sub.endsAt ? new Date(sub.endsAt) : null;

    const current = await this.billingRepository.findSubscriptionByEntity(entityType, entityId);
    if (this.isSupersededByActiveSubscription(current, sub.subscriptionId)) return;

    await this.billingRepository.upsertEntitySubscription(entityId, {
      entityType,
      tier: effectiveTier,
      status,
      seats: PERSONAL_PLAN_SEATS,
      stripeCustomerId: sub.customerId || null,
      stripeSubscriptionId: sub.subscriptionId,
      currentPeriodEnd: periodEnd,
      cancelAtPeriodEnd: sub.cancelled,
    });
    this.invalidateRevenueCache();

    if (entityType === BillingEntityType.USER && status !== SubscriptionStatus.INCOMPLETE) {
      await this.enforceApiKeyQuota(entityId, effectiveTier);
    }
  }

  private async syncFromStripe(sub: StripeSubscription, customerId: string): Promise<void> {
    const metadata = sub.metadata ?? {};
    const entityType = metadata.entityType as BillingEntityType | undefined;
    const entityId = metadata.entityId;
    const tier = metadata.tier as PlanTier | undefined;
    if (!entityType || !entityId || !tier) return;

    const status = STRIPE_STATUS_MAP[sub.status] ?? SubscriptionStatus.INCOMPLETE;
    const item = sub.items.data[0];

    const current = await this.billingRepository.findSubscriptionByEntity(entityType, entityId);
    if (this.isSupersededByActiveSubscription(current, sub.id)) return;

    await this.billingRepository.upsertEntitySubscription(entityId, {
      entityType,
      tier: status === SubscriptionStatus.CANCELED ? PlanTier.FREE : tier,
      status,
      seats: item?.quantity ?? 1,
      stripeCustomerId: customerId,
      stripeSubscriptionId: sub.id,
      currentPeriodEnd: item?.current_period_end ? new Date(item.current_period_end * 1000) : null,
      cancelAtPeriodEnd: sub.cancel_at_period_end ?? false,
    });
    this.invalidateRevenueCache();
  }

  async enforceApiKeyQuota(userId: string, tier: PlanTier): Promise<void> {
    const limit = PLAN_DEFINITIONS[tier].maxApiKeys;
    if (limit === null) return;
    const keys = await this.billingRepository.findApiKeyIdsNewestFirst(userId);
    if (keys.length <= limit) return;
    const excessIds = keys.slice(limit).map((key) => key.id);
    await this.billingRepository.deleteApiKeysByIds(excessIds);
  }

  private invalidateRevenueCache(): void {
    this.cache.invalidate(REVENUE_CACHE_PREFIX);
  }
}
