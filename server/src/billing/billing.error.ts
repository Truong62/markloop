import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { PlanTier } from 'src/shared/constants/plan.constants';

interface QuotaErrorBody {
  code: 'QUOTA_EXCEEDED' | 'FEATURE_LOCKED';
  metric: string;
  limit: number | null;
  used: number;
  requiredTier: PlanTier | null;
  upgradeUrl: string;
}

export class QuotaExceededException extends HttpException {
  constructor(body: Omit<QuotaErrorBody, 'code' | 'upgradeUrl'>) {
    super(
      { code: 'QUOTA_EXCEEDED', upgradeUrl: '/pricing', ...body } satisfies QuotaErrorBody,
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}

export class FeatureLockedException extends HttpException {
  constructor(body: Omit<QuotaErrorBody, 'code' | 'upgradeUrl' | 'limit' | 'used'>) {
    super(
      {
        code: 'FEATURE_LOCKED',
        upgradeUrl: '/pricing',
        limit: 0,
        used: 0,
        ...body,
      } satisfies QuotaErrorBody,
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}

export const NoPaymentGatewayException = new BadRequestException('No payment gateway configured');

export const ActivePlanExistsException = new BadRequestException(
  'You already have an active plan — use "change plan" instead of buying a new one.',
);

export const LemonPlanExistsException = new BadRequestException(
  'You already have a plan on Lemon — use "change plan" instead of buying a new one.',
);

export const StripePlanExistsException = new BadRequestException(
  'You already have a plan on Stripe — use "change plan" instead of buying a new one.',
);

export const NoSubscriptionToManageException = new NotFoundException('No subscription to manage');

export const NoLemonSubscriptionToManageException = new NotFoundException('No Lemon subscription to manage');

export const LemonPortalUnavailableException = new ServiceUnavailableException(
  'Could not get the management link from Lemon Squeezy',
);

export const ChangePlanUnsupportedException = new BadRequestException(
  'Changing plan is only supported on Lemon Squeezy',
);

export const NoActivePlanToChangeException = new BadRequestException(
  'No active plan to change — subscribe first.',
);

export const AlreadyOnPlanException = new BadRequestException('You are already on this plan.');

export const CancelUnsupportedException = new BadRequestException(
  'Cancelling is only supported on Lemon Squeezy',
);

export const NoPlanToCancelException = new NotFoundException('No plan to cancel.');

export const FreePlanNotCancellableException = new BadRequestException(
  'The Free plan does not need cancelling.',
);

export const NoGatewayToCancelException = new ServiceUnavailableException(
  'No payment gateway configured to cancel this subscription',
);

export const ResumeUnsupportedException = new BadRequestException(
  'Resuming is only supported on Lemon Squeezy',
);

export const NoPlanToResumeException = new NotFoundException('No plan to resume.');

export const MissingStripeSignatureException = new BadRequestException('Missing stripe-signature header');

export const InvalidStripeSignatureException = new BadRequestException('Invalid Stripe webhook signature');

export const InvalidLemonSignatureException = new BadRequestException('Invalid Lemon Squeezy signature');

export const BillingWorkspaceNotFoundException = new NotFoundException('Workspace not found');

export const BillingOwnerRequiredException = new ForbiddenException(
  'Only the workspace owner can manage billing',
);

export const NoActivePromoException = new BadRequestException('No active promo');

export const BillingUserNotFoundException = new NotFoundException('User not found');

export const PromoUnavailableException = new BadRequestException('This promo is no longer available');

export const PromoAlreadyClaimedException = new BadRequestException('Promo already claimed');

export const cannotCheckoutTierException = (tier: PlanTier) =>
  new BadRequestException(`Cannot checkout tier ${tier}`);

export const cannotChangeToTierException = (tier: PlanTier) =>
  new BadRequestException(`Cannot change to tier ${tier} (cancel the plan to return to Free)`);

export const lemonCheckoutVariantMissingException = (tier: PlanTier) =>
  new BadRequestException(`Tier ${tier} has no Lemon variant configured (LEMON_VARIANT_*)`);

export const lemonVariantMissingException = (tier: PlanTier) =>
  new BadRequestException(`Tier ${tier} has no Lemon variant configured.`);

export const stripePriceMissingException = (tier: PlanTier) =>
  new BadRequestException(`Tier ${tier} has no Stripe price configured (STRIPE_PRICE_*)`);
