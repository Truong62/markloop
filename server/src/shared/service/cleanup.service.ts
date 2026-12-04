import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { CleanupRepository } from '../repository/cleanup.repo';

// Nothing reads expired auth rows or months-old log rows, but they accumulate forever — purge them daily
// so the hot tables (refresh_tokens, verification_codes) and append-only logs stay bounded.
@Injectable()
export class CleanupService {
  private readonly logger = new Logger(CleanupService.name);
  private static readonly LOG_RETENTION_DAYS = 180;
  private static readonly MS_PER_DAY = 24 * 60 * 60 * 1000;

  constructor(private readonly cleanupRepository: CleanupRepository) {}

  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async purgeExpiredRows(): Promise<void> {
    const now = new Date();
    const logCutoff = new Date(now.getTime() - CleanupService.LOG_RETENTION_DAYS * CleanupService.MS_PER_DAY);

    try {
      const [refreshTokens, verificationCodes, activityLogs, auditLogs, webhookEvents] = await Promise.all([
        this.cleanupRepository.deleteRefreshTokensExpiredBefore(now),
        this.cleanupRepository.deleteVerificationCodesExpiredBefore(now),
        this.cleanupRepository.deleteActivityLogsCreatedBefore(logCutoff),
        this.cleanupRepository.deleteAuditLogsCreatedBefore(logCutoff),
        this.cleanupRepository.deleteWebhookEventsCreatedBefore(logCutoff),
      ]);

      const total =
        refreshTokens.count +
        verificationCodes.count +
        activityLogs.count +
        auditLogs.count +
        webhookEvents.count;
      if (total > 0) {
        this.logger.log(
          `Purged ${refreshTokens.count} refresh token(s), ${verificationCodes.count} verification code(s), ` +
            `${activityLogs.count} activity log(s), ${auditLogs.count} audit log(s), ${webhookEvents.count} webhook event(s)`,
        );
      }
    } catch (error) {
      this.logger.error(`Purge failed: ${String(error)}`);
    }
  }
}
