import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

export type ActivityContext = {
  targetType?: string;
  targetId?: string;
  ip?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
};

@Injectable()
export class ActivityService {
  private readonly logger = new Logger(ActivityService.name);

  constructor(private readonly prismaService: PrismaService) {}

  // Fire-and-forget: activity logging must never break or slow the action it records, so failures are
  // swallowed (logged at debug) and callers don't await the write.
  log(userId: string, action: string, context: ActivityContext = {}): void {
    void this.prismaService.userActivityLog
      .create({
        data: {
          userId,
          action,
          targetType: context.targetType ?? null,
          targetId: context.targetId ?? null,
          ip: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          metadata: (context.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
        },
      })
      .catch((error) => {
        this.logger.debug(`Failed to record activity "${action}" for ${userId}: ${String(error)}`);
      });
  }
}
