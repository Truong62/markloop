import { Injectable } from '@nestjs/common';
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
export class ActivityRepository {
  constructor(private readonly prismaService: PrismaService) {}

  async create(userId: string, action: string, context: ActivityContext): Promise<void> {
    await this.prismaService.userActivityLog.create({
      data: {
        userId,
        action,
        targetType: context.targetType ?? null,
        targetId: context.targetId ?? null,
        ip: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        metadata: (context.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      },
      select: { id: true },
    });
  }

  async hasActivitySince(userId: string, since: Date): Promise<boolean> {
    const recentActivity = await this.prismaService.userActivityLog.findFirst({
      where: { userId, createdAt: { gte: since } },
      select: { id: true },
    });
    return recentActivity !== null;
  }

  async findActiveUserIdsSince(since: Date): Promise<string[]> {
    const activeUsers = await this.prismaService.userActivityLog.groupBy({
      by: ['userId'],
      where: { createdAt: { gte: since } },
    });
    return activeUsers.map((activeUser) => activeUser.userId);
  }
}
