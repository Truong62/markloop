import { Global, Module } from '@nestjs/common';
import { BillingReconcileService } from './billing-reconcile.service';
import { BillingWebhookService } from './billing-webhook.service';
import { BillingController } from './billing.controller';
import { BillingRepository } from './billing.repo';
import { BillingService } from './billing.service';
import { LemonService } from './lemon.service';
import { PlanService } from './plan.service';
import { StripeService } from './stripe.service';

@Global()
@Module({
  controllers: [BillingController],
  providers: [
    BillingRepository,
    PlanService,
    StripeService,
    LemonService,
    BillingWebhookService,
    BillingService,
    BillingReconcileService,
  ],
  exports: [PlanService, BillingService, LemonService, BillingReconcileService],
})
export class BillingModule {}
