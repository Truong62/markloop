import { Injectable } from '@nestjs/common';
import { ActivityService } from 'src/activity/activity.service';
import { InMemoryCacheService } from 'src/shared/service/in-memory-cache.service';
import { AdminStatsRepo } from './admin-stats.repo';

const STATS_CACHE_KEY = 'admin:stats';
const STATS_TTL_MS = 2 * 60 * 1000;

@Injectable()
export class AdminStatsService {
  constructor(
    private readonly adminStatsRepo: AdminStatsRepo,
    private readonly cache: InMemoryCacheService,
    private readonly activityService: ActivityService,
  ) {}

  getStats() {
    return this.cache.getOrSet(STATS_CACHE_KEY, STATS_TTL_MS, () => this.computeStats());
  }

  async getPresence() {
    const userIds = await this.activityService.getOnlineUserIds();
    return { online: userIds.length, userIds };
  }

  private async computeStats() {
    const {
      totalUsers,
      activeUsers,
      blockedUsers,
      pendingUsers,
      totalProjects,
      enabledProjects,
      workspaces,
      subscriptions,
    } = await this.adminStatsRepo.findCounts();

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
