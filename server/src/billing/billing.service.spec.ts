import { BadRequestException } from '@nestjs/common';
import { ActivityService } from 'src/activity/activity.service';
import envConfig from 'src/shared/config';
import { BillingEntityType, PlanTier, SubscriptionStatus } from 'src/shared/constants/plan.constants';
import { SharedUserRepository } from 'src/shared/repository/sharedUser.repo';
import { EmailService } from 'src/shared/service/email.service';
import { InMemoryCacheService } from 'src/shared/service/in-memory-cache.service';
import { BillingWebhookService } from './billing-webhook.service';
import { BillingRepository } from './billing.repo';
import { BillingService } from './billing.service';
import { LemonService } from './lemon.service';
import { PlanService } from './plan.service';
import { StripeService } from './stripe.service';

const USER_ID = 'user-1';
const USER_EMAIL = 'user@markloop.test';
const WORKSPACE_ID = 'workspace-1';
const REVENUE_CACHE_PREFIX = 'admin:analytics:revenue';
const LEMON_CHECKOUT_URL = 'https://lemon.test/checkout';
const STRIPE_CHECKOUT_URL = 'https://stripe.test/checkout';
const STRIPE_PERIOD_END_SECONDS = 1_785_542_400;
const ACTIVE_PLAN_MESSAGE =
  'You already have an active plan — use "change plan" instead of buying a new one.';

const createRepositoryStub = () => ({
  findSubscriptionByEntity: jest.fn().mockResolvedValue(null),
  findSubscriptionByProviderId: jest.fn().mockResolvedValue(null),
  upsertEntitySubscription: jest.fn().mockResolvedValue(undefined),
  createWebhookEvent: jest.fn().mockResolvedValue(undefined),
  findApiKeyIdsNewestFirst: jest.fn().mockResolvedValue([]),
  deleteApiKeysByIds: jest.fn().mockResolvedValue(undefined),
  findPlanByTier: jest.fn().mockImplementation((tier: PlanTier) => Promise.resolve({ tier })),
});

const createLemonStub = () => ({
  isEnabled: true,
  verifySignature: jest.fn().mockReturnValue(true),
  eventName: jest.fn().mockReturnValue('subscription_updated'),
  parseSubscription: jest.fn(),
  tierForVariant: jest.fn().mockReturnValue(PlanTier.PRO),
  variantIdFor: jest.fn().mockReturnValue('variant-pro'),
  hasLiveSubscription: jest.fn().mockResolvedValue(false),
  createCheckout: jest.fn().mockResolvedValue(LEMON_CHECKOUT_URL),
});

const createStripeStub = () => ({
  isEnabled: false,
  constructEvent: jest.fn(),
  priceIdFor: jest.fn().mockReturnValue('price-pro'),
  hasLiveSubscription: jest.fn().mockResolvedValue(false),
  createCheckoutSession: jest.fn().mockResolvedValue(STRIPE_CHECKOUT_URL),
});

const buildBillingService = () => {
  const repository = createRepositoryStub();
  const lemon = createLemonStub();
  const stripe = createStripeStub();
  const cache = { invalidate: jest.fn() };
  const sharedUserRepository = {
    findUnique: jest.fn().mockResolvedValue({ id: USER_ID, email: USER_EMAIL }),
  };
  const webhookService = new BillingWebhookService(
    repository as unknown as BillingRepository,
    stripe as unknown as StripeService,
    lemon as unknown as LemonService,
    cache as unknown as InMemoryCacheService,
  );
  const service = new BillingService(
    repository as unknown as BillingRepository,
    sharedUserRepository as unknown as SharedUserRepository,
    stripe as unknown as StripeService,
    lemon as unknown as LemonService,
    {} as PlanService,
    webhookService,
    {} as ActivityService,
    cache as unknown as InMemoryCacheService,
    {} as EmailService,
  );
  return { service, webhookService, repository, lemon, stripe, cache, sharedUserRepository };
};

const lemonSubscription = (overrides: Record<string, unknown> = {}) => ({
  subscriptionId: 'lemon-sub-1',
  customerId: 'lemon-customer-1',
  status: 'active',
  variantId: 'variant-pro',
  renewsAt: '2026-08-01T00:00:00.000Z',
  endsAt: null,
  cancelled: false,
  custom: { entityType: BillingEntityType.USER, entityId: USER_ID, tier: PlanTier.PRO },
  ...overrides,
});

const stripeSubscriptionEvent = (overrides: Record<string, unknown> = {}) => ({
  id: 'evt_1',
  type: 'customer.subscription.updated',
  data: {
    object: {
      id: 'stripe-sub-1',
      customer: 'stripe-customer-1',
      status: 'active',
      cancel_at_period_end: false,
      metadata: { entityType: BillingEntityType.USER, entityId: USER_ID, tier: PlanTier.PRO },
      items: { data: [{ quantity: 3, current_period_end: STRIPE_PERIOD_END_SECONDS }] },
      ...overrides,
    },
  },
});

const expectBadRequest = async (promise: Promise<unknown>, message: string) => {
  await expect(promise).rejects.toBeInstanceOf(BadRequestException);
  await expect(promise).rejects.toHaveProperty('message', message);
};

describe('Lemon subscription sync', () => {
  const sync = async (
    context: ReturnType<typeof buildBillingService>,
    subscription: ReturnType<typeof lemonSubscription>,
  ) => {
    context.lemon.parseSubscription.mockReturnValue(subscription);
    await context.webhookService.handleLemonWebhook(Buffer.from('{}'), 'signature');
  };

  it('upserts, invalidates the revenue cache, then enforces the API key quota in that order', async () => {
    const context = buildBillingService();

    await sync(context, lemonSubscription());

    expect(context.repository.findSubscriptionByEntity).toHaveBeenCalledWith(BillingEntityType.USER, USER_ID);
    expect(context.repository.upsertEntitySubscription).toHaveBeenCalledWith(USER_ID, {
      entityType: BillingEntityType.USER,
      tier: PlanTier.PRO,
      status: SubscriptionStatus.ACTIVE,
      seats: 1,
      stripeCustomerId: 'lemon-customer-1',
      stripeSubscriptionId: 'lemon-sub-1',
      currentPeriodEnd: new Date('2026-08-01T00:00:00.000Z'),
      cancelAtPeriodEnd: false,
    });
    expect(context.cache.invalidate).toHaveBeenCalledWith(REVENUE_CACHE_PREFIX);
    expect(context.repository.findApiKeyIdsNewestFirst).toHaveBeenCalledWith(USER_ID);

    const [guardOrder] = context.repository.findSubscriptionByEntity.mock.invocationCallOrder;
    const [upsertOrder] = context.repository.upsertEntitySubscription.mock.invocationCallOrder;
    const [invalidateOrder] = context.cache.invalidate.mock.invocationCallOrder;
    const [enforceOrder] = context.repository.findApiKeyIdsNewestFirst.mock.invocationCallOrder;
    expect(guardOrder).toBeLessThan(upsertOrder);
    expect(upsertOrder).toBeLessThan(invalidateOrder);
    expect(invalidateOrder).toBeLessThan(enforceOrder);
  });

  it('ignores an event for an old subscription when a different subscription is active', async () => {
    const context = buildBillingService();
    context.repository.findSubscriptionByEntity.mockResolvedValue({
      stripeSubscriptionId: 'lemon-sub-new',
      status: SubscriptionStatus.PAST_DUE,
    });

    await sync(context, lemonSubscription({ status: 'expired' }));

    expect(context.repository.upsertEntitySubscription).not.toHaveBeenCalled();
    expect(context.cache.invalidate).not.toHaveBeenCalled();
    expect(context.repository.findApiKeyIdsNewestFirst).not.toHaveBeenCalled();
  });

  it.each([
    ['the same subscription', { stripeSubscriptionId: 'lemon-sub-1', status: SubscriptionStatus.ACTIVE }],
    [
      'an inactive subscription',
      { stripeSubscriptionId: 'lemon-sub-old', status: SubscriptionStatus.CANCELED },
    ],
    ['a row without provider id', { stripeSubscriptionId: null, status: SubscriptionStatus.ACTIVE }],
  ])('applies the event when the current row is %s', async (_label, current) => {
    const context = buildBillingService();
    context.repository.findSubscriptionByEntity.mockResolvedValue(current);

    await sync(context, lemonSubscription());

    expect(context.repository.upsertEntitySubscription).toHaveBeenCalledTimes(1);
  });

  it('drops an expired subscription to Free and deletes API keys above the Free limit', async () => {
    const context = buildBillingService();
    context.lemon.tierForVariant.mockReturnValue(null);
    context.repository.findApiKeyIdsNewestFirst.mockResolvedValue([
      { id: 'key-newest' },
      { id: 'key-middle' },
      { id: 'key-oldest' },
    ]);

    await sync(
      context,
      lemonSubscription({
        status: 'expired',
        variantId: '',
        customerId: '',
        renewsAt: null,
        endsAt: '2026-07-01T00:00:00.000Z',
        custom: { entityType: BillingEntityType.USER, entityId: USER_ID },
      }),
    );

    expect(context.repository.upsertEntitySubscription).toHaveBeenCalledWith(USER_ID, {
      entityType: BillingEntityType.USER,
      tier: PlanTier.FREE,
      status: SubscriptionStatus.CANCELED,
      seats: 1,
      stripeCustomerId: null,
      stripeSubscriptionId: 'lemon-sub-1',
      currentPeriodEnd: new Date('2026-07-01T00:00:00.000Z'),
      cancelAtPeriodEnd: false,
    });
    expect(context.repository.deleteApiKeysByIds).toHaveBeenCalledWith(['key-middle', 'key-oldest']);
  });

  it('skips a non-expired event whose variant maps to no tier', async () => {
    const context = buildBillingService();
    context.lemon.tierForVariant.mockReturnValue(null);

    await sync(
      context,
      lemonSubscription({ custom: { entityType: BillingEntityType.USER, entityId: USER_ID } }),
    );

    expect(context.repository.findSubscriptionByEntity).not.toHaveBeenCalled();
    expect(context.repository.upsertEntitySubscription).not.toHaveBeenCalled();
  });

  it('resolves the entity from the stored subscription when custom data is missing', async () => {
    const context = buildBillingService();
    context.repository.findSubscriptionByProviderId.mockResolvedValue({
      entityType: BillingEntityType.WORKSPACE,
      userId: null,
      workspaceId: WORKSPACE_ID,
    });

    await sync(context, lemonSubscription({ custom: {} }));

    expect(context.repository.findSubscriptionByProviderId).toHaveBeenCalledWith('lemon-sub-1');
    expect(context.repository.upsertEntitySubscription).toHaveBeenCalledWith(
      WORKSPACE_ID,
      expect.objectContaining({ entityType: BillingEntityType.WORKSPACE, tier: PlanTier.PRO }),
    );
    expect(context.repository.findApiKeyIdsNewestFirst).not.toHaveBeenCalled();
  });

  it('skips the event when custom data is missing and no stored subscription matches', async () => {
    const context = buildBillingService();

    await sync(context, lemonSubscription({ custom: {} }));

    expect(context.repository.findSubscriptionByEntity).not.toHaveBeenCalled();
    expect(context.repository.upsertEntitySubscription).not.toHaveBeenCalled();
  });
});

describe('Stripe subscription sync', () => {
  const sync = async (
    context: ReturnType<typeof buildBillingService>,
    event: ReturnType<typeof stripeSubscriptionEvent>,
  ) => {
    context.stripe.constructEvent.mockReturnValue(event);
    await context.webhookService.handleStripeWebhook(Buffer.from('{}'), 'signature');
  };

  it('records the event, upserts and invalidates the revenue cache without touching API keys', async () => {
    const context = buildBillingService();

    await sync(context, stripeSubscriptionEvent());

    expect(context.repository.createWebhookEvent).toHaveBeenCalledWith('evt_1', 'stripe');
    expect(context.repository.findSubscriptionByEntity).toHaveBeenCalledWith(BillingEntityType.USER, USER_ID);
    expect(context.repository.upsertEntitySubscription).toHaveBeenCalledWith(USER_ID, {
      entityType: BillingEntityType.USER,
      tier: PlanTier.PRO,
      status: SubscriptionStatus.ACTIVE,
      seats: 3,
      stripeCustomerId: 'stripe-customer-1',
      stripeSubscriptionId: 'stripe-sub-1',
      currentPeriodEnd: new Date(STRIPE_PERIOD_END_SECONDS * 1000),
      cancelAtPeriodEnd: false,
    });
    expect(context.cache.invalidate).toHaveBeenCalledWith(REVENUE_CACHE_PREFIX);
    expect(context.repository.findApiKeyIdsNewestFirst).not.toHaveBeenCalled();

    const [eventOrder] = context.repository.createWebhookEvent.mock.invocationCallOrder;
    const [guardOrder] = context.repository.findSubscriptionByEntity.mock.invocationCallOrder;
    const [upsertOrder] = context.repository.upsertEntitySubscription.mock.invocationCallOrder;
    const [invalidateOrder] = context.cache.invalidate.mock.invocationCallOrder;
    expect(eventOrder).toBeLessThan(guardOrder);
    expect(guardOrder).toBeLessThan(upsertOrder);
    expect(upsertOrder).toBeLessThan(invalidateOrder);
  });

  it('ignores an event for an old subscription when a different subscription is active', async () => {
    const context = buildBillingService();
    context.repository.findSubscriptionByEntity.mockResolvedValue({
      stripeSubscriptionId: 'stripe-sub-new',
      status: SubscriptionStatus.TRIALING,
    });

    await sync(context, stripeSubscriptionEvent({ status: 'canceled' }));

    expect(context.repository.upsertEntitySubscription).not.toHaveBeenCalled();
    expect(context.cache.invalidate).not.toHaveBeenCalled();
  });

  it.each([
    ['canceled', PlanTier.FREE, SubscriptionStatus.CANCELED],
    ['incomplete_expired', PlanTier.FREE, SubscriptionStatus.CANCELED],
    ['unpaid', PlanTier.PRO, SubscriptionStatus.PAST_DUE],
    ['paused', PlanTier.PRO, SubscriptionStatus.INCOMPLETE],
  ])('maps Stripe status %s to tier %s and status %s', async (stripeStatus, tier, status) => {
    const context = buildBillingService();

    await sync(context, stripeSubscriptionEvent({ status: stripeStatus }));

    expect(context.repository.upsertEntitySubscription).toHaveBeenCalledWith(
      USER_ID,
      expect.objectContaining({ tier, status }),
    );
  });

  it('skips an event id that was already recorded', async () => {
    const context = buildBillingService();
    context.repository.createWebhookEvent.mockRejectedValue(new Error('duplicate'));

    await sync(context, stripeSubscriptionEvent());

    expect(context.repository.findSubscriptionByEntity).not.toHaveBeenCalled();
    expect(context.repository.upsertEntitySubscription).not.toHaveBeenCalled();
  });
});

describe('BillingService.createCheckout check order', () => {
  const successUrl = `${envConfig.FRONTEND_URL}/settings?tab=billing&checkout=success`;
  const cancelUrl = `${envConfig.FRONTEND_URL}/pricing?checkout=cancel`;
  const checkoutEntity = { entityType: BillingEntityType.USER, entityId: USER_ID, tier: PlanTier.PRO };
  const activePaidSubscription = {
    tier: PlanTier.PRO,
    status: SubscriptionStatus.PAST_DUE,
    stripeCustomerId: 'stripe-customer-1',
  };

  const useStripe = (context: ReturnType<typeof buildBillingService>) => {
    context.lemon.isEnabled = false;
    context.stripe.isEnabled = true;
  };

  it('rejects first when no payment gateway is configured', async () => {
    const context = buildBillingService();
    context.lemon.isEnabled = false;
    context.repository.findSubscriptionByEntity.mockResolvedValue(activePaidSubscription);

    await expectBadRequest(
      context.service.createCheckout(USER_ID, PlanTier.FREE),
      'No payment gateway configured',
    );
    expect(context.repository.findSubscriptionByEntity).not.toHaveBeenCalled();
  });

  it('rejects an active paid plan before validating the tier', async () => {
    const context = buildBillingService();
    context.repository.findSubscriptionByEntity.mockResolvedValue(activePaidSubscription);

    await expectBadRequest(context.service.createCheckout(USER_ID, PlanTier.FREE), ACTIVE_PLAN_MESSAGE);
  });

  it('rejects the Free tier before looking up the user', async () => {
    const context = buildBillingService();

    await expectBadRequest(
      context.service.createCheckout(USER_ID, PlanTier.FREE),
      'Cannot checkout tier FREE',
    );
    expect(context.sharedUserRepository.findUnique).not.toHaveBeenCalled();
  });

  it('rejects a missing Lemon variant before asking Lemon for live subscriptions', async () => {
    const context = buildBillingService();
    context.lemon.variantIdFor.mockReturnValue(null);

    await expectBadRequest(
      context.service.createCheckout(USER_ID, PlanTier.PRO),
      'Tier PRO has no Lemon variant configured (LEMON_VARIANT_*)',
    );
    expect(context.lemon.hasLiveSubscription).not.toHaveBeenCalled();
  });

  it('rejects when Lemon already holds a live subscription for the email', async () => {
    const context = buildBillingService();
    context.lemon.hasLiveSubscription.mockResolvedValue(true);

    await expectBadRequest(
      context.service.createCheckout(USER_ID, PlanTier.PRO),
      'You already have a plan on Lemon — use "change plan" instead of buying a new one.',
    );
    expect(context.lemon.hasLiveSubscription).toHaveBeenCalledWith(USER_EMAIL);
    expect(context.lemon.createCheckout).not.toHaveBeenCalled();
  });

  it('creates a Lemon checkout when every check passes', async () => {
    const context = buildBillingService();

    await expect(context.service.createCheckout(USER_ID, PlanTier.PRO)).resolves.toEqual({
      url: LEMON_CHECKOUT_URL,
    });
    expect(context.lemon.createCheckout).toHaveBeenCalledWith({
      variantId: 'variant-pro',
      email: USER_EMAIL,
      redirectUrl: successUrl,
      custom: checkoutEntity,
    });
    expect(context.stripe.createCheckoutSession).not.toHaveBeenCalled();
  });

  it('rejects a missing Stripe price before asking Stripe for live subscriptions', async () => {
    const context = buildBillingService();
    useStripe(context);
    context.stripe.priceIdFor.mockReturnValue(null);

    await expectBadRequest(
      context.service.createCheckout(USER_ID, PlanTier.PRO),
      'Tier PRO has no Stripe price configured (STRIPE_PRICE_*)',
    );
    expect(context.stripe.hasLiveSubscription).not.toHaveBeenCalled();
  });

  it('rejects when Stripe already holds a live subscription', async () => {
    const context = buildBillingService();
    useStripe(context);
    context.stripe.hasLiveSubscription.mockResolvedValue(true);

    await expectBadRequest(
      context.service.createCheckout(USER_ID, PlanTier.PRO),
      'You already have a plan on Stripe — use "change plan" instead of buying a new one.',
    );
    expect(context.stripe.hasLiveSubscription).toHaveBeenCalledWith({
      customerId: undefined,
      email: USER_EMAIL,
    });
    expect(context.stripe.createCheckoutSession).not.toHaveBeenCalled();
  });

  it('creates a Stripe checkout session reusing the stored customer id', async () => {
    const context = buildBillingService();
    useStripe(context);
    context.repository.findSubscriptionByEntity.mockResolvedValue({
      tier: PlanTier.PRO,
      status: SubscriptionStatus.CANCELED,
      stripeCustomerId: 'stripe-customer-1',
    });

    await expect(context.service.createCheckout(USER_ID, PlanTier.PRO)).resolves.toEqual({
      url: STRIPE_CHECKOUT_URL,
    });
    expect(context.stripe.createCheckoutSession).toHaveBeenCalledWith({
      priceId: 'price-pro',
      quantity: 1,
      customerId: 'stripe-customer-1',
      customerEmail: USER_EMAIL,
      successUrl,
      cancelUrl,
      metadata: checkoutEntity,
    });
    expect(context.lemon.createCheckout).not.toHaveBeenCalled();
  });
});

describe('PlanService.resolveContext', () => {
  const buildPlanService = () => {
    const repository = createRepositoryStub();
    const service = new PlanService(repository as unknown as BillingRepository);
    return { service, repository };
  };

  it('uses the user subscription tier while its status keeps access', async () => {
    const { service, repository } = buildPlanService();
    repository.findSubscriptionByEntity.mockResolvedValue({
      tier: PlanTier.PRO,
      status: SubscriptionStatus.PAST_DUE,
      seats: 2,
    });

    await expect(service.resolveContext(USER_ID)).resolves.toEqual({
      entityType: BillingEntityType.USER,
      entityId: USER_ID,
      tier: PlanTier.PRO,
      plan: { tier: PlanTier.PRO },
      status: SubscriptionStatus.PAST_DUE,
      seats: 2,
    });
    expect(repository.findSubscriptionByEntity).toHaveBeenCalledWith(BillingEntityType.USER, USER_ID);
  });

  it('falls back to Free, ACTIVE and one seat for a user without subscription', async () => {
    const { service } = buildPlanService();

    await expect(service.resolveContext(USER_ID)).resolves.toEqual({
      entityType: BillingEntityType.USER,
      entityId: USER_ID,
      tier: PlanTier.FREE,
      plan: { tier: PlanTier.FREE },
      status: SubscriptionStatus.ACTIVE,
      seats: 1,
    });
  });

  it('downgrades the tier to Free but keeps the stored status when access is lost', async () => {
    const { service, repository } = buildPlanService();
    repository.findSubscriptionByEntity.mockResolvedValue({
      tier: PlanTier.MAX,
      status: SubscriptionStatus.CANCELED,
      seats: 4,
    });

    await expect(service.resolveContext(USER_ID)).resolves.toEqual({
      entityType: BillingEntityType.USER,
      entityId: USER_ID,
      tier: PlanTier.FREE,
      plan: { tier: PlanTier.FREE },
      status: SubscriptionStatus.CANCELED,
      seats: 4,
    });
  });

  it('bills the workspace when a workspace id is given', async () => {
    const { service, repository } = buildPlanService();
    repository.findSubscriptionByEntity.mockResolvedValue({
      tier: PlanTier.PRO,
      status: SubscriptionStatus.ACTIVE,
      seats: 5,
    });

    await expect(service.resolveContext(USER_ID, WORKSPACE_ID)).resolves.toEqual({
      entityType: BillingEntityType.WORKSPACE,
      entityId: WORKSPACE_ID,
      tier: PlanTier.PRO,
      plan: { tier: PlanTier.PRO },
      status: SubscriptionStatus.ACTIVE,
      seats: 5,
    });
    expect(repository.findSubscriptionByEntity).toHaveBeenCalledWith(
      BillingEntityType.WORKSPACE,
      WORKSPACE_ID,
    );
  });

  it.each([[''], [null], [undefined]])('bills the user when the workspace id is %p', async (workspaceId) => {
    const { service, repository } = buildPlanService();

    await expect(service.resolveContext(USER_ID, workspaceId)).resolves.toMatchObject({
      entityType: BillingEntityType.USER,
      entityId: USER_ID,
    });
    expect(repository.findSubscriptionByEntity).toHaveBeenCalledWith(BillingEntityType.USER, USER_ID);
  });
});
