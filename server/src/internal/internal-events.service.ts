import { Injectable } from '@nestjs/common';
import { BillingReconcileService } from 'src/billing/billing-reconcile.service';
import { AiWatchdogService } from 'src/pin/ai-watchdog.service';
import envConfig from 'src/shared/config';
import { CleanupService } from 'src/shared/service/cleanup.service';
import { InternalJob } from './internal-events.dto';
import { InvalidCronSecretException } from './internal-events.error';
import { isSecretMatch } from './secret-match.helper';

@Injectable()
export class InternalEventsService {
  private readonly jobHandlers: Record<InternalJob, () => Promise<void>> = {
    [InternalJob.DAILY_MAINTENANCE]: () => this.runDailyMaintenance(),
    [InternalJob.AI_SWEEP]: () => this.aiWatchdogService.expireStalePins(),
  };

  constructor(
    private readonly cleanupService: CleanupService,
    private readonly billingReconcileService: BillingReconcileService,
    private readonly aiWatchdogService: AiWatchdogService,
  ) {}

  async runJob(job: InternalJob, secret: string): Promise<void> {
    if (!isSecretMatch(secret, envConfig.CRON_SECRET)) throw InvalidCronSecretException;

    await this.jobHandlers[job]();
  }

  private async runDailyMaintenance(): Promise<void> {
    await this.cleanupService.purgeExpiredRows();
    await this.cleanupService.purgeExpiredServerlessState();
    await this.billingReconcileService.reconcileExpiredSubscriptions();
  }
}
