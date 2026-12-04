import { Injectable } from '@nestjs/common';
import { UserStatus, type PlanTier } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

export type AdminStatsCounts = {
  totalUsers: number;
  activeUsers: number;
  blockedUsers: number;
  pendingUsers: number;
  totalProjects: number;
  enabledProjects: number;
  workspaces: number;
  subscriptions: { tier: PlanTier; _count: number }[];
};

@Injectable()
export class AdminStatsRepo {
  constructor(private readonly prismaService: PrismaService) {}

  async findCounts(): Promise<AdminStatsCounts> {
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

    return {
      totalUsers,
      activeUsers,
      blockedUsers,
      pendingUsers,
      totalProjects,
      enabledProjects,
      workspaces,
      subscriptions,
    };
  }
}
