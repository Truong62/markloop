import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import envConfig from 'src/shared/config';
import { PlanTier } from 'src/shared/constants/plan.constants';
import Stripe from 'stripe';

// nodenext resolves Stripe's default import to StripeConstructor (without the namespace types),
// so derive types from the instance instead of Stripe.X.
type StripeClient = InstanceType<typeof Stripe>;
type RetrievedSubscription = Awaited<ReturnType<StripeClient['subscriptions']['retrieve']>>;
// Drop lastResponse: webhook event.data.object is a plain Subscription without the response metadata.
export type StripeSubscription = Omit<RetrievedSubscription, 'lastResponse'>;
export type StripeEvent = ReturnType<StripeClient['webhooks']['constructEvent']>;
type RetrievedInvoice = Awaited<ReturnType<StripeClient['invoices']['retrieve']>>;
export type StripeInvoice = Omit<RetrievedInvoice, 'lastResponse'>;

const TIER_PRICE_ENV: Record<string, string | undefined> = {
  [PlanTier.PRO]: envConfig.STRIPE_PRICE_PRO,
  [PlanTier.MAX]: envConfig.STRIPE_PRICE_MAX,
};

const LIVE_SUBSCRIPTION_STATUSES = ['active', 'trialing', 'past_due'];
const SUBSCRIPTION_LOOKUP_LIMIT = 10;

@Injectable()
export class StripeService {
  private readonly client: StripeClient | null;

  constructor() {
    this.client = envConfig.STRIPE_SECRET_KEY ? new Stripe(envConfig.STRIPE_SECRET_KEY) : null;
  }

  get isEnabled(): boolean {
    return this.client !== null;
  }

  private requireClient(): StripeClient {
    if (!this.client) throw new ServiceUnavailableException('Stripe is not configured');
    return this.client;
  }

  priceIdFor(tier: PlanTier): string | null {
    return TIER_PRICE_ENV[tier] ?? null;
  }

  async createCheckoutSession(params: {
    priceId: string;
    quantity: number;
    customerId?: string;
    customerEmail?: string;
    successUrl: string;
    cancelUrl: string;
    metadata: Record<string, string>;
  }): Promise<string> {
    const session = await this.requireClient().checkout.sessions.create({
      mode: 'subscription',
      line_items: [{ price: params.priceId, quantity: params.quantity }],
      customer: params.customerId,
      customer_email: params.customerId ? undefined : params.customerEmail,
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
      metadata: params.metadata,
      subscription_data: { metadata: params.metadata },
      allow_promotion_codes: true,
    });
    if (!session.url) throw new ServiceUnavailableException('Could not create the checkout session');
    return session.url;
  }

  async createPortalSession(customerId: string, returnUrl: string): Promise<string> {
    const session = await this.requireClient().billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });
    return session.url;
  }

  constructEvent(payload: Buffer, signature: string): StripeEvent {
    if (!envConfig.STRIPE_WEBHOOK_SECRET) {
      throw new ServiceUnavailableException('STRIPE_WEBHOOK_SECRET is not configured');
    }
    return this.requireClient().webhooks.constructEvent(payload, signature, envConfig.STRIPE_WEBHOOK_SECRET);
  }

  extractInvoiceSubscriptionId(invoice: StripeInvoice): string | null {
    const invoiceShape = invoice as unknown as {
      subscription?: string | { id?: string };
      parent?: { subscription_details?: { subscription?: string | { id?: string } } };
    };
    const candidate = invoiceShape.subscription ?? invoiceShape.parent?.subscription_details?.subscription;
    if (typeof candidate === 'string') return candidate;
    if (candidate && typeof candidate.id === 'string') return candidate.id;
    return null;
  }

  async getSubscription(subscriptionId: string): Promise<StripeSubscription> {
    return this.requireClient().subscriptions.retrieve(subscriptionId);
  }

  async cancelAtPeriodEnd(subscriptionId: string): Promise<void> {
    await this.requireClient().subscriptions.update(subscriptionId, { cancel_at_period_end: true });
  }

  async hasLiveSubscription(params: { customerId?: string; email?: string }): Promise<boolean> {
    const client = this.requireClient();
    let customerId = params.customerId;
    if (!customerId && params.email) {
      const customers = await client.customers.list({ email: params.email, limit: 1 });
      customerId = customers.data[0]?.id;
    }
    if (!customerId) return false;
    const subs = await client.subscriptions.list({
      customer: customerId,
      status: 'all',
      limit: SUBSCRIPTION_LOOKUP_LIMIT,
    });
    return subs.data.some((s) => LIVE_SUBSCRIPTION_STATUSES.includes(s.status));
  }
}
