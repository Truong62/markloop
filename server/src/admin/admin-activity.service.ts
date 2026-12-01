import { Injectable } from '@nestjs/common';
import type { Prisma } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class AdminActivityService {
  constructor(private readonly prismaService: PrismaService) {}

  async list(params: {
    page: number;
    pageSize: number;
    userId?: string;
    action?: string;
    from?: Date;
    to?: Date;
    sortBy?: 'createdAt';
    sortDir?: 'asc' | 'desc';
  }) {
    const where: Prisma.UserActivityLogWhereInput = {
      ...(params.userId ? { userId: params.userId } : {}),
      ...(params.action ? { action: params.action } : {}),
      ...(params.from || params.to
        ? {
            createdAt: {
              ...(params.from ? { gte: params.from } : {}),
              ...(params.to ? { lte: params.to } : {}),
            },
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prismaService.userActivityLog.findMany({
        where,
        orderBy: { [params.sortBy ?? 'createdAt']: params.sortDir ?? 'desc' },
        skip: (params.page - 1) * params.pageSize,
        take: params.pageSize,
      }),
      this.prismaService.userActivityLog.count({ where }),
    ]);

    const userIds = [...new Set(rows.map((row) => row.userId))];
    const users = await this.prismaService.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, name: true, email: true },
    });
    const userById = new Map(users.map((u) => [u.id, u]));

    return {
      items: rows.map((row) => ({
        id: row.id,
        userId: row.userId,
        userName: userById.get(row.userId)?.name ?? '—',
        userEmail: userById.get(row.userId)?.email ?? null,
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        ip: row.ip,
        metadata: row.metadata,
        createdAt: row.createdAt,
      })),
      total,
      page: params.page,
      pageSize: params.pageSize,
    };
  }

  // Recent activity for one user (drives the timeline in the user detail drawer).
  async forUser(userId: string, limit = 30) {
    const rows = await this.prismaService.userActivityLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows.map((row) => ({
      id: row.id,
      action: row.action,
      targetType: row.targetType,
      targetId: row.targetId,
      createdAt: row.createdAt,
    }));
  }
}
