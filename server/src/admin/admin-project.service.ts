import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, ProjectVisibility } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { AuditService, type AdminActor } from './audit.service';

const adminProjectSelect = {
  id: true,
  name: true,
  slug: true,
  sourceType: true,
  visibility: true,
  enabled: true,
  ownerId: true,
  owner: { select: { id: true, email: true, name: true } },
  workspaceId: true,
  workspace: { select: { id: true, name: true } },
  _count: { select: { pins: true, versions: true } },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ProjectSelect;

type AdminProjectRow = Prisma.ProjectGetPayload<{ select: typeof adminProjectSelect }>;

const toAdminProject = (project: AdminProjectRow) => ({
  id: project.id,
  name: project.name,
  slug: project.slug,
  sourceType: project.sourceType,
  visibility: project.visibility,
  enabled: project.enabled,
  ownerId: project.ownerId,
  owner: project.owner,
  workspaceId: project.workspaceId,
  workspace: project.workspace,
  pinCount: project._count.pins,
  versionCount: project._count.versions,
  createdAt: project.createdAt,
  updatedAt: project.updatedAt,
});

@Injectable()
export class AdminProjectService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async list(params: {
    query?: string;
    ownerId?: string;
    workspaceId?: string;
    visibility?: string;
    enabled?: boolean;
    page: number;
    pageSize: number;
    sortBy?: 'createdAt' | 'name';
    sortDir?: 'asc' | 'desc';
  }) {
    const where: Prisma.ProjectWhereInput = {
      ...(params.ownerId ? { ownerId: params.ownerId } : {}),
      ...(params.workspaceId ? { workspaceId: params.workspaceId } : {}),
      ...(params.visibility ? { visibility: params.visibility as ProjectVisibility } : {}),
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
        orderBy: { [params.sortBy ?? 'createdAt']: params.sortDir ?? 'desc' },
        skip: (params.page - 1) * params.pageSize,
        take: params.pageSize,
      }),
      this.prismaService.project.count({ where }),
    ]);
    return { items: rows.map(toAdminProject), total, page: params.page, pageSize: params.pageSize };
  }

  async detail(id: string) {
    const project = await this.prismaService.project.findUnique({
      where: { id },
      select: adminProjectSelect,
    });
    if (!project) throw new NotFoundException('Project not found');
    return toAdminProject(project);
  }

  async update(actor: AdminActor, id: string, data: { enabled?: boolean; visibility?: ProjectVisibility }) {
    const project = await this.prismaService.project.update({
      where: { id },
      data,
      select: adminProjectSelect,
    });
    await this.auditService.log(actor, 'project.update', 'project', id, data);
    return toAdminProject(project);
  }

  async remove(actor: AdminActor, id: string) {
    await this.prismaService.project.delete({ where: { id } });
    await this.auditService.log(actor, 'project.delete', 'project', id);
    return { message: 'Project deleted' };
  }
}
