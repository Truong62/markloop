import { Injectable } from '@nestjs/common';
import type { Prisma } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { toSkipTake } from './admin-pagination';
import { adminOwnerSelect } from './admin-user.repo';
import type { AdminWorkspaceListQueryDTO } from './admin.dto';

const adminWorkspaceSelect = {
  id: true,
  name: true,
  slug: true,
  ownerId: true,
  owner: { select: adminOwnerSelect },
  _count: { select: { members: true, projects: true } },
  createdAt: true,
} satisfies Prisma.WorkspaceSelect;

export type AdminWorkspaceRow = Prisma.WorkspaceGetPayload<{ select: typeof adminWorkspaceSelect }>;

@Injectable()
export class AdminWorkspaceRepo {
  constructor(private readonly prismaService: PrismaService) {}

  async findMany(params: AdminWorkspaceListQueryDTO): Promise<{ rows: AdminWorkspaceRow[]; total: number }> {
    const where: Prisma.WorkspaceWhereInput = {
      ...(params.ownerId ? { ownerId: params.ownerId } : {}),
      ...(params.query
        ? {
            OR: [
              { name: { contains: params.query, mode: 'insensitive' } },
              { slug: { contains: params.query, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prismaService.workspace.findMany({
        where,
        select: adminWorkspaceSelect,
        orderBy: { [params.sortBy ?? 'createdAt']: params.sortDir },
        ...toSkipTake(params),
      }),
      this.prismaService.workspace.count({ where }),
    ]);
    return { rows, total };
  }

  findById(id: string): Promise<AdminWorkspaceRow | null> {
    return this.prismaService.workspace.findUnique({
      where: { id },
      select: adminWorkspaceSelect,
    });
  }

  findOwnerId(id: string): Promise<{ ownerId: string } | null> {
    return this.prismaService.workspace.findUnique({
      where: { id },
      select: { ownerId: true },
    });
  }
}
