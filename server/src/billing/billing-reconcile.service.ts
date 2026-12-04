import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { BillingWebhookService } from './billing-webhook.service';
import { BillingRepository } from './billing.repo';
import { LemonService } from './lemon.service';
import { ACTIVE_STATUSES } from './plan.service';

@Injectable()
export class BillingReconcileService {
  private readonly logger = new Logger(BillingReconcileService.name);
  private static readonly GRACE_MS = 6 * 60 * 60 * 1000;

  constructor(
    private readonly billingRepository: BillingRepository,
    private readonly billingWebhookService: BillingWebhookService,
    private readonly lemon: LemonService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async reconcileExpiredSubscriptions(): Promise<void> {
    if (!this.lemon.isEnabled) return;

    const cutoff = new Date(Date.now() - BillingReconcileService.GRACE_MS);
    const suspects = await this.billingRepository.findOverduePaidSubscriptions(ACTIVE_STATUSES, cutoff);

    if (suspects.length === 0) return;
    this.logger.log(`Reconciling ${suspects.length} suspected past-due subscription(s) with Lemon`);

    let downgraded = 0;
    for (const { stripeSubscriptionId } of suspects) {
      if (!stripeSubscriptionId) continue;
      try {
        const expired = await this.billingWebhookService.reconcileLemonSubscription(stripeSubscriptionId);
        if (expired) downgraded++;
      } catch (error) {
        this.logger.warn(`Failed to reconcile sub ${stripeSubscriptionId}: ${String(error)}`);
      }
    }

    if (downgraded > 0) this.logger.log(`Downgraded ${downgraded} expired subscription(s) to Free`);
  }
}
