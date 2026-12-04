import { Injectable, Logger } from '@nestjs/common';
import { CleanupRepository } from '../repository/cleanup.repo';

@Injectable()
export class CleanupService {
  private readonly logger = new Logger(CleanupService.name);
  private static readonly LOG_RETENTION_DAYS = 180;
  private static readonly MS_PER_DAY = 24 * 60 * 60 * 1000;
  private static readonly CHUNK_SESSION_RETENTION_MS = CleanupService.MS_PER_DAY;

  constructor(private readonly cleanupRepository: CleanupRepository) {}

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

  async purgeExpiredServerlessState(): Promise<void> {
    const now = new Date();
    const chunkSessionCutoff = new Date(now.getTime() - CleanupService.CHUNK_SESSION_RETENTION_MS);

    try {
      const [throttleHits, watchLeases, chunkSessions] = await Promise.all([
        this.cleanupRepository.deleteThrottleHitsExpiredBefore(now),
        this.cleanupRepository.deleteMcpWatchLeasesExpiredBefore(now),
        this.cleanupRepository.deleteMcpChunkSessionsCreatedBefore(chunkSessionCutoff),
      ]);

      if (throttleHits.count + watchLeases.count + chunkSessions.count > 0) {
        this.logger.log(
          `Purged ${throttleHits.count} throttle hit(s), ${watchLeases.count} watch lease(s), ` +
            `${chunkSessions.count} chunk session(s)`,
        );
      }
    } catch (error) {
      this.logger.error(`Serverless state purge failed: ${String(error)}`);
    }
  }
}
