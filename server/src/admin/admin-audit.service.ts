import { Injectable } from '@nestjs/common';
import type { Prisma } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class AdminAuditService {
  constructor(private readonly prismaService: PrismaService) {}

  async list(params: {
    page: number;
    pageSize: number;
    action?: string;
    actorId?: string;
    from?: Date;
    to?: Date;
    sortBy?: 'createdAt';
    sortDir?: 'asc' | 'desc';
  }) {
    const where: Prisma.AdminAuditLogWhereInput = {
      ...(params.action ? { action: params.action } : {}),
      ...(params.actorId ? { actorId: params.actorId } : {}),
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
      this.prismaService.adminAuditLog.findMany({
        where,
        orderBy: { [params.sortBy ?? 'createdAt']: params.sortDir ?? 'desc' },
        skip: (params.page - 1) * params.pageSize,
        take: params.pageSize,
      }),
      this.prismaService.adminAuditLog.count({ where }),
    ]);

    const actorIds = [...new Set(rows.map((row) => row.actorId))];
    const actors = await this.prismaService.user.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, name: true },
    });
    const nameById = new Map(actors.map((actor) => [actor.id, actor.name]));

    return {
      items: rows.map((row) => ({
        id: row.id,
        actorId: row.actorId,
        actorName: nameById.get(row.actorId) ?? '—',
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        metadata: row.metadata,
        createdAt: row.createdAt,
      })),
      total,
      page: params.page,
      pageSize: params.pageSize,
    };
  }
}
