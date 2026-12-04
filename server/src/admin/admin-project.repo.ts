import { Injectable } from '@nestjs/common';
import type { Prisma, Project } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { toSkipTake } from './admin-pagination';
import { adminOwnerSelect } from './admin-user.repo';
import type { AdminProjectListQueryDTO, AdminUpdateProjectDTO } from './admin.dto';

const adminProjectSelect = {
  id: true,
  name: true,
  slug: true,
  sourceType: true,
  visibility: true,
  enabled: true,
  ownerId: true,
  owner: { select: adminOwnerSelect },
  workspaceId: true,
  workspace: { select: { id: true, name: true } },
  _count: { select: { pins: true, versions: true } },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ProjectSelect;

export type AdminProjectRow = Prisma.ProjectGetPayload<{ select: typeof adminProjectSelect }>;

@Injectable()
export class AdminProjectRepo {
  constructor(private readonly prismaService: PrismaService) {}

  async findMany(params: AdminProjectListQueryDTO): Promise<{ rows: AdminProjectRow[]; total: number }> {
    const where: Prisma.ProjectWhereInput = {
      ...(params.ownerId ? { ownerId: params.ownerId } : {}),
      ...(params.workspaceId ? { workspaceId: params.workspaceId } : {}),
      ...(params.visibility ? { visibility: params.visibility } : {}),
      ...(params.enabled !== undefined ? { enabled: params.enabled } : {}),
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
      this.prismaService.project.findMany({
        where,
        select: adminProjectSelect,
        orderBy: { [params.sortBy ?? 'createdAt']: params.sortDir },
        ...toSkipTake(params),
      }),
      this.prismaService.project.count({ where }),
    ]);
    return { rows, total };
  }

  findById(id: string): Promise<AdminProjectRow | null> {
    return this.prismaService.project.findUnique({
      where: { id },
      select: adminProjectSelect,
    });
  }

  update(id: string, data: AdminUpdateProjectDTO): Promise<AdminProjectRow> {
    return this.prismaService.project.update({
      where: { id },
      data,
      select: adminProjectSelect,
    });
  }

  delete(id: string): Promise<Project> {
    return this.prismaService.project.delete({ where: { id } });
  }
}
