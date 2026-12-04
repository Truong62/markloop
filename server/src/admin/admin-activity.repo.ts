import { Injectable } from '@nestjs/common';
import type { Prisma, UserActivityLog } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { buildCreatedAtRange, toSkipTake } from './admin-pagination';
import type { AdminActivityListQueryDTO } from './admin.dto';

@Injectable()
export class AdminActivityRepo {
  constructor(private readonly prismaService: PrismaService) {}

  async findMany(params: AdminActivityListQueryDTO): Promise<{ rows: UserActivityLog[]; total: number }> {
    const where: Prisma.UserActivityLogWhereInput = {
      ...(params.userId ? { userId: params.userId } : {}),
      ...(params.action ? { action: params.action } : {}),
      ...buildCreatedAtRange(params.from, params.to),
    };

    const [rows, total] = await Promise.all([
      this.prismaService.userActivityLog.findMany({
        where,
        orderBy: { [params.sortBy ?? 'createdAt']: params.sortDir },
        ...toSkipTake(params),
      }),
      this.prismaService.userActivityLog.count({ where }),
    ]);
    return { rows, total };
  }

  findRecentByUser(userId: string, limit: number): Promise<UserActivityLog[]> {
    return this.prismaService.userActivityLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }
}
