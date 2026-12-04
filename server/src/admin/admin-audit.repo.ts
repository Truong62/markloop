import { Injectable } from '@nestjs/common';
import type { AdminAuditLog, Prisma } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { buildCreatedAtRange, toSkipTake } from './admin-pagination';
import type { AdminAuditListQueryDTO } from './admin.dto';

export type AdminAuditLogEntry = {
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Record<string, unknown>;
};

@Injectable()
export class AdminAuditRepo {
  constructor(private readonly prismaService: PrismaService) {}

  async findMany(params: AdminAuditListQueryDTO): Promise<{ rows: AdminAuditLog[]; total: number }> {
    const where: Prisma.AdminAuditLogWhereInput = {
      ...(params.action ? { action: params.action } : {}),
      ...(params.actorId ? { actorId: params.actorId } : {}),
      ...buildCreatedAtRange(params.from, params.to),
    };

    const [rows, total] = await Promise.all([
      this.prismaService.adminAuditLog.findMany({
        where,
        orderBy: { [params.sortBy ?? 'createdAt']: params.sortDir },
        ...toSkipTake(params),
      }),
      this.prismaService.adminAuditLog.count({ where }),
    ]);
    return { rows, total };
  }

  create({ actorId, action, targetType, targetId, metadata }: AdminAuditLogEntry) {
    return this.prismaService.adminAuditLog.create({
      data: {
        actorId,
        action,
        targetType,
        targetId,
        metadata: (metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  }
}
