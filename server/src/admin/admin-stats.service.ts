import { Injectable } from '@nestjs/common';
import { UserStatus } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { InMemoryCacheService } from 'src/shared/service/in-memory-cache.service';

const STATS_TTL_MS = 2 * 60 * 1000;

@Injectable()
export class AdminStatsService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly cache: InMemoryCacheService,
  ) {}

  getStats() {
    return this.cache.getOrSet('admin:stats', STATS_TTL_MS, () => this.computeStats());
  }

  private async computeStats() {
    const [
      totalUsers,
      activeUsers,
      blockedUsers,
      pendingUsers,
      totalProjects,
      enabledProjects,
      workspaces,
      subscriptions,
    ] = await Promise.all([
      this.prismaService.user.count(),
      this.prismaService.user.count({ where: { status: UserStatus.ACTIVE } }),
      this.prismaService.user.count({ where: { status: UserStatus.BLOCKED } }),
      this.prismaService.user.count({ where: { status: UserStatus.PENDING } }),
      this.prismaService.project.count(),
      this.prismaService.project.count({ where: { enabled: true } }),
      this.prismaService.workspace.count(),
      this.prismaService.subscription.groupBy({
        by: ['tier'],
        where: { status: 'ACTIVE' },
        _count: true,
      }),
    ]);

    const byTier: Record<string, number> = {};
    let activeSubscriptions = 0;
    for (const row of subscriptions) {
      byTier[row.tier] = row._count;
      activeSubscriptions += row._count;
    }

    return {
      users: { total: totalUsers, active: activeUsers, blocked: blockedUsers, pending: pendingUsers },
      projects: { total: totalProjects, enabled: enabledProjects },
      workspaces,
      subscriptions: { active: activeSubscriptions, byTier },
    };
  }
}
