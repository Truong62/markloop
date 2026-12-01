import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import envConfig from 'src/shared/config';
import { PlanTier } from 'src/shared/constants/plan.constants';
import { request } from 'undici';

const LEMON_API = 'https://api.lemonsqueezy.com/v1';

const TIER_VARIANT_ENV: Record<string, string | undefined> = {
  [PlanTier.PRO]: envConfig.LEMON_VARIANT_PRO,
  [PlanTier.MAX]: envConfig.LEMON_VARIANT_MAX,
};

// Lemon Squeezy status → our SubscriptionStatus (mapped in BillingService; kept as raw string here).
export interface LemonSubscription {
  subscriptionId: string;
  customerId: string;
  status: string; // on_trial | active | paused | past_due | unpaid | cancelled | expired
  variantId: string;
  renewsAt: string | null;
  endsAt: string | null;
  cancelled: boolean;
  // custom data embedded at checkout — identifies which entity this belongs to.
  custom: Record<string, string>;
}

export interface LemonOrder {
  orderId: string;
  total: number; // cents
  currency: string;
  status: string;
  custom: Record<string, string>;
}

// A subscription invoice: fires for renewals AND for the prorated charge Lemon bills immediately when
// changing tier mid-cycle (updateVariant). billingReason distinguishes "initial" (already recorded via
// the order_created webhook — must be skipped to avoid double counting) from "renewal" / "updated".
export interface LemonInvoice {
  invoiceId: string;
  subscriptionId: string;
  total: number; // cents
  currency: string;
  status: string;
  billingReason: string | null;
}

@Injectable()
export class LemonService {
  private readonly logger = new Logger(LemonService.name);

  // Upstream response bodies can contain internal detail — log them server-side, give clients a generic 503.
  private upstreamError(context: string, statusCode: number, body: string): ServiceUnavailableException {
    this.logger.error(`Lemon ${context} failed (${statusCode}): ${body}`);
    return new ServiceUnavailableException('Payment provider request failed — please try again later.');
  }

  get enabled(): boolean {
    return Boolean(envConfig.LEMON_API_KEY && envConfig.LEMON_STORE_ID);
  }

  variantIdFor(tier: PlanTier): string | null {
    return TIER_VARIANT_ENV[tier] ?? null;
  }

  // Reverse map: variant_id (from webhook/API) → tier. The TRUSTWORTHY tier source after a plan change
  // (custom_data.tier keeps its original checkout value and does NOT update with the new plan).
  tierForVariant(variantId: string): PlanTier | null {
    for (const [tier, vid] of Object.entries(TIER_VARIANT_ENV)) {
      if (vid && String(vid) === String(variantId)) return tier as PlanTier;
    }
    return null;
  }

  private require(): { apiKey: string; storeId: string } {
    if (!envConfig.LEMON_API_KEY || !envConfig.LEMON_STORE_ID) {
      throw new ServiceUnavailableException('Lemon Squeezy is not configured');
    }
    return { apiKey: envConfig.LEMON_API_KEY, storeId: envConfig.LEMON_STORE_ID };
  }

  // Create a checkout overlay/redirect. custom data is attached so the webhook knows the entity (like Stripe metadata).
  async createCheckout(params: {
    variantId: string;
    email?: string;
    redirectUrl: string;
    custom: Record<string, string>;
  }): Promise<string> {
    const { apiKey, storeId } = this.require();

    const body = {
      data: {
        type: 'checkouts',
        attributes: {
          checkout_data: {
            email: params.email,
            custom: params.custom,
          },
          product_options: { redirect_url: params.redirectUrl },
        },
        relationships: {
          store: { data: { type: 'stores', id: String(storeId) } },
          variant: { data: { type: 'variants', id: String(params.variantId) } },
        },
      },
    };

    const res = await request(`${LEMON_API}/checkouts`, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.api+json',
        'Content-Type': 'application/vnd.api+json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (res.statusCode >= 300) {
      throw this.upstreamError('checkout', res.statusCode, await res.body.text());
    }

    const json = (await res.body.json()) as {
      data?: { attributes?: { url?: string } };
    };
    const url = json.data?.attributes?.url;
    if (!url) throw new ServiceUnavailableException('Lemon did not return a checkout URL');
    return url;
  }

  // Create a discount code. Users redeem it themselves by typing it into Lemon's hosted checkout overlay —
  // Lemon validates/applies/tracks redemptions server-side, so there is no local discount-application logic.
  async createDiscount(params: {
    name: string;
    code: string;
    amountType: 'percent' | 'fixed';
    amount: number;
    duration: 'once' | 'repeating' | 'forever';
    durationInMonths?: number;
    maxRedemptions?: number;
    expiresAt?: Date;
    variantIds?: string[];
  }): Promise<{ id: string; code: string }> {
    const { storeId } = this.require();
    const body = {
      data: {
        type: 'discounts',
        attributes: {
          name: params.name,
          code: params.code,
          amount: params.amount,
          amount_type: params.amountType,
          is_limited_redemptions: params.maxRedemptions !== undefined,
          max_redemptions: params.maxRedemptions,
          duration: params.duration,
          duration_in_months: params.durationInMonths,
          expires_at: params.expiresAt?.toISOString() ?? null,
          is_limited_to_products: Boolean(params.variantIds?.length),
        },
        relationships: {
          store: { data: { type: 'stores', id: String(storeId) } },
          ...(params.variantIds?.length
            ? { variants: { data: params.variantIds.map((id) => ({ type: 'variants', id: String(id) })) } }
            : {}),
        },
      },
    };
    const json = (await this.apiRequest('/discounts', 'POST', body)) as {
      data?: { id?: string; attributes?: { code?: string } };
    };
    if (!json.data?.id) throw new ServiceUnavailableException('Lemon did not return a discount id');
    return { id: json.data.id, code: json.data.attributes?.code ?? params.code };
  }

  async listDiscounts(): Promise<
    Array<{ id: string; name: string; code: string; amount: number; amountType: string; timesUsed: number }>
  > {
    const { storeId } = this.require();
    const json = (await this.apiRequest(`/discounts?filter[store_id]=${storeId}`, 'GET')) as {
      data?: Array<{
        id: string;
        attributes: { name: string; code: string; amount: number; amount_type: string; times_used: number };
      }>;
    };
    return (json.data ?? []).map((d) => ({
      id: d.id,
      name: d.attributes.name,
      code: d.attributes.code,
      amount: d.attributes.amount,
      amountType: d.attributes.amount_type,
      timesUsed: d.attributes.times_used,
    }));
  }

  async deleteDiscount(discountId: string): Promise<void> {
    await this.apiRequest(`/discounts/${discountId}`, 'DELETE');
  }

  private async apiRequest(
    path: string,
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    body?: unknown,
    options?: { treat404AsNull?: boolean },
  ): Promise<unknown> {
    const { apiKey } = this.require();
    const res = await request(`${LEMON_API}${path}`, {
      method,
      headers: {
        Accept: 'application/vnd.api+json',
        Authorization: `Bearer ${apiKey}`,
        ...(body ? { 'Content-Type': 'application/vnd.api+json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    // 404 = subscription no longer exists on Lemon (caller distinguishes this from transient 5xx/429 errors, which still throw).
    if (res.statusCode === 404 && options?.treat404AsNull) {
      await res.body.dump();
      return null;
    }
    if (res.statusCode >= 300) {
      throw this.upstreamError(`${method} ${path}`, res.statusCode, await res.body.text());
    }
    // DELETE returns an empty body in some cases → wrap in try.
    try {
      return await res.body.json();
    } catch {
      return null;
    }
  }

  // Fetch the REAL status of a subscription from Lemon (source of truth). Used by the reconciliation cron
  // when a subscription_expired webhook is suspected dropped. Returns null if gone from Lemon (404) → caller treats as expired.
  async fetchSubscription(subscriptionId: string): Promise<LemonSubscription | null> {
    const json = (await this.apiRequest(`/subscriptions/${subscriptionId}`, 'GET', undefined, {
      treat404AsNull: true,
    })) as {
      data?: {
        id?: string;
        attributes?: {
          status?: string;
          customer_id?: number | string;
          variant_id?: number | string;
          renews_at?: string | null;
          ends_at?: string | null;
          cancelled?: boolean;
        };
      };
    } | null;
    if (!json?.data?.id || !json.data.attributes) return null;
    // GET does not return custom_data (only webhooks do) → leave empty; syncFromLemon falls back to looking up
    // the entity by subscriptionId from the existing record, so custom is not needed here.
    return this.parseSubscription({ data: json.data, meta: {} });
  }

  // Lemon customer portal link (change card, cancel, view invoices). Pre-signed URL, expires in ~24h → fetch on-demand.
  async getCustomerPortalUrl(subscriptionId: string): Promise<string | null> {
    const json = (await this.apiRequest(`/subscriptions/${subscriptionId}`, 'GET')) as {
      data?: { attributes?: { urls?: { customer_portal?: string } } };
    } | null;
    return json?.data?.attributes?.urls?.customer_portal ?? null;
  }

  // Is there still a "live" subscription on Lemon for this email (any status except 'expired')? Used to block
  // duplicate purchases when local has not yet synced the webhook. filter[user_email] is Lemon's official filter.
  async hasLiveSubscription(email: string): Promise<boolean> {
    const json = (await this.apiRequest(
      `/subscriptions?filter[user_email]=${encodeURIComponent(email)}`,
      'GET',
    )) as { data?: Array<{ attributes?: { status?: string } }> } | null;
    return (json?.data ?? []).some((s) => s.attributes?.status && s.attributes.status !== 'expired');
  }

  // Change plan (Pro↔Max): PATCH variant_id. Lemon auto-prorates the difference.
  async updateVariant(subscriptionId: string, variantId: string): Promise<void> {
    await this.apiRequest(`/subscriptions/${subscriptionId}`, 'PATCH', {
      data: {
        type: 'subscriptions',
        id: String(subscriptionId),
        attributes: { variant_id: Number(variantId) },
      },
    });
  }

  // Cancel (DELETE = cancel at period end, still usable until ends_at) or resume (PATCH cancelled:false).
  async setCancelled(subscriptionId: string, cancelled: boolean): Promise<void> {
    if (cancelled) {
      await this.apiRequest(`/subscriptions/${subscriptionId}`, 'DELETE');
    } else {
      await this.apiRequest(`/subscriptions/${subscriptionId}`, 'PATCH', {
        data: { type: 'subscriptions', id: String(subscriptionId), attributes: { cancelled: false } },
      });
    }
  }

  // Lemon signs webhooks with HMAC-SHA256 (x-signature header) over the raw body.
  verifySignature(payload: Buffer, signature: string | undefined): boolean {
    if (!envConfig.LEMON_WEBHOOK_SECRET || !signature) return false;
    const digest = createHmac('sha256', envConfig.LEMON_WEBHOOK_SECRET).update(payload).digest('hex');
    const a = Buffer.from(digest, 'utf8');
    const b = Buffer.from(signature, 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }

  // Parse subscription_* webhook payload → canonical shape.
  parseSubscription(payload: unknown): LemonSubscription | null {
    const body = payload as {
      meta?: { event_name?: string; custom_data?: Record<string, string> };
      data?: {
        id?: string;
        attributes?: {
          status?: string;
          customer_id?: number | string;
          variant_id?: number | string;
          renews_at?: string | null;
          ends_at?: string | null;
          cancelled?: boolean;
        };
      };
    };
    const attr = body.data?.attributes;
    if (!body.data?.id || !attr) return null;

    return {
      subscriptionId: String(body.data.id),
      customerId: String(attr.customer_id ?? ''),
      status: attr.status ?? 'expired',
      variantId: String(attr.variant_id ?? ''),
      renewsAt: attr.renews_at ?? null,
      endsAt: attr.ends_at ?? null,
      cancelled: attr.cancelled ?? false,
      // custom_data lives under meta (Lemon puts custom checkout data here when sending webhooks).
      custom: body.meta?.custom_data ?? {},
    };
  }

  eventName(payload: unknown): string | null {
    const body = payload as { meta?: { event_name?: string } };
    return body.meta?.event_name ?? null;
  }

  // Parse subscription_payment_success / subscription_payment_failed webhook payload (a "subscription-invoices" resource).
  parseInvoice(payload: unknown): LemonInvoice | null {
    const body = payload as {
      data?: {
        id?: string;
        attributes?: {
          subscription_id?: number | string;
          total?: number;
          currency?: string;
          status?: string;
          billing_reason?: string;
        };
      };
    };
    const attr = body.data?.attributes;
    if (!body.data?.id || attr?.subscription_id === undefined) return null;
    return {
      invoiceId: String(body.data.id),
      subscriptionId: String(attr.subscription_id),
      total: attr.total ?? 0,
      currency: (attr.currency ?? 'usd').toLowerCase(),
      status: attr.status ?? 'paid',
      billingReason: attr.billing_reason ?? null,
    };
  }

  // Parse order_created webhook payload → a booked payment. Returns null if it's not a usable order.
  parseOrder(payload: unknown): LemonOrder | null {
    const body = payload as {
      meta?: { custom_data?: Record<string, string> };
      data?: {
        id?: string;
        attributes?: { total?: number; currency?: string; status?: string };
      };
    };
    const attr = body.data?.attributes;
    if (!body.data?.id || !attr) return null;
    return {
      orderId: String(body.data.id),
      total: attr.total ?? 0, // Lemon order total is in cents
      currency: (attr.currency ?? 'usd').toLowerCase(),
      status: attr.status ?? 'paid',
      custom: body.meta?.custom_data ?? {},
    };
  }
}
