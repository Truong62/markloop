import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from 'src/prisma/prisma.service';

// Nothing reads expired auth rows or months-old log rows, but they accumulate forever — purge them daily
// so the hot tables (refresh_tokens, verification_codes) and append-only logs stay bounded.
@Injectable()
export class CleanupService {
  private readonly logger = new Logger(CleanupService.name);
  private static readonly LOG_RETENTION_DAYS = 180;

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async purgeExpiredRows(): Promise<void> {
    const now = new Date();
    const logCutoff = new Date(now.getTime() - CleanupService.LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000);

    try {
      const [refreshTokens, verificationCodes, activityLogs, auditLogs, webhookEvents] = await Promise.all([
        this.prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: now } } }),
        this.prisma.verificationCode.deleteMany({ where: { expiresAt: { lt: now } } }),
        this.prisma.userActivityLog.deleteMany({ where: { createdAt: { lt: logCutoff } } }),
        this.prisma.adminAuditLog.deleteMany({ where: { createdAt: { lt: logCutoff } } }),
        this.prisma.webhookEvent.deleteMany({ where: { createdAt: { lt: logCutoff } } }),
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
