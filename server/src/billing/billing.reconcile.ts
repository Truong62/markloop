import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from 'src/prisma/prisma.service';
import { PlanTier, SubscriptionStatus } from 'src/shared/constants/plan.constants';
import { BillingService } from './billing.service';
import { LemonService } from './lemon.service';

// Safety net for dropped subscription_expired webhooks: re-check suspected past-due subs against Lemon
// (source of truth) before downgrading, so a delayed renewal is never mistaken for an expiry. Idempotent.
@Injectable()
export class BillingReconcileService {
  private readonly logger = new Logger(BillingReconcileService.name);
  // Grace window so a renewal/webhook that is only minutes late is not reconciled prematurely.
  private static readonly GRACE_MS = 6 * 60 * 60 * 1000; // 6h

  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: BillingService,
    private readonly lemon: LemonService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async reconcileExpiredSubscriptions(): Promise<void> {
    if (!this.lemon.enabled) return;

    const cutoff = new Date(Date.now() - BillingReconcileService.GRACE_MS);
    const suspects = await this.prisma.subscription.findMany({
      where: {
        tier: { not: PlanTier.FREE },
        status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING, SubscriptionStatus.PAST_DUE] },
        currentPeriodEnd: { not: null, lt: cutoff },
        stripeSubscriptionId: { not: null },
      },
      select: { id: true, stripeSubscriptionId: true },
    });

    if (suspects.length === 0) return;
    this.logger.log(`Reconciling ${suspects.length} suspected past-due subscription(s) with Lemon`);

    let downgraded = 0;
    for (const sub of suspects) {
      if (!sub.stripeSubscriptionId) continue;
      try {
        const expired = await this.billing.reconcileLemonSubscription(sub.stripeSubscriptionId);
        if (expired) downgraded++;
      } catch (error) {
        // Transient error (rate-limit/network): skip and retry next run — never downgrade when unsure.
        this.logger.warn(`Failed to reconcile sub ${sub.stripeSubscriptionId}: ${String(error)}`);
      }
    }

    if (downgraded > 0) this.logger.log(`Downgraded ${downgraded} expired subscription(s) to Free`);
  }
}
