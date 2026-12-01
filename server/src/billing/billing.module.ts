import { Global, Module } from '@nestjs/common';
import { BillingController } from './billing.controller';
import { BillingReconcileService } from './billing.reconcile';
import { BillingService } from './billing.service';
import { LemonService } from './lemon.service';
import { PlanService } from './plan.service';
import { StripeService } from './stripe.service';

@Global()
@Module({
  controllers: [BillingController],
  providers: [PlanService, StripeService, LemonService, BillingService, BillingReconcileService],
  exports: [PlanService, BillingService, LemonService],
})
export class BillingModule {}
