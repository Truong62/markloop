import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class CleanupRepository {
  constructor(private readonly prismaService: PrismaService) {}

  deleteRefreshTokensExpiredBefore(now: Date) {
    return this.prismaService.refreshToken.deleteMany({ where: { expiresAt: { lt: now } } });
  }

  deleteVerificationCodesExpiredBefore(now: Date) {
    return this.prismaService.verificationCode.deleteMany({ where: { expiresAt: { lt: now } } });
  }

  deleteActivityLogsCreatedBefore(cutoff: Date) {
    return this.prismaService.userActivityLog.deleteMany({ where: { createdAt: { lt: cutoff } } });
  }

  deleteAuditLogsCreatedBefore(cutoff: Date) {
    return this.prismaService.adminAuditLog.deleteMany({ where: { createdAt: { lt: cutoff } } });
  }

  deleteWebhookEventsCreatedBefore(cutoff: Date) {
    return this.prismaService.webhookEvent.deleteMany({ where: { createdAt: { lt: cutoff } } });
  }

  deleteThrottleHitsExpiredBefore(now: Date) {
    return this.prismaService.throttleHit.deleteMany({ where: { expiresAt: { lt: now } } });
  }

  deleteMcpWatchLeasesExpiredBefore(now: Date) {
    return this.prismaService.mcpWatchLease.deleteMany({ where: { expiresAt: { lt: now } } });
  }

  deleteMcpChunkSessionsCreatedBefore(cutoff: Date) {
    return this.prismaService.mcpChunkSession.deleteMany({ where: { createdAt: { lt: cutoff } } });
  }
}
