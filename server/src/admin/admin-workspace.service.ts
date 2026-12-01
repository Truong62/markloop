import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from 'generated/prisma/client';
import { BillingService } from 'src/billing/billing.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { BillingEntityType } from 'src/shared/constants/plan.constants';
import { AlreadyWorkspaceOwnerException } from 'src/workspace/workspace.error';
import { WorkspaceRepository } from 'src/workspace/workspace.repo';
import { AuditService, type AdminActor } from './audit.service';

const adminWorkspaceSelect = {
  id: true,
  name: true,
  slug: true,
  ownerId: true,
  owner: { select: { id: true, email: true, name: true } },
  _count: { select: { members: true, projects: true } },
  createdAt: true,
} satisfies Prisma.WorkspaceSelect;

type AdminWorkspaceRow = Prisma.WorkspaceGetPayload<{ select: typeof adminWorkspaceSelect }>;

const toAdminWorkspace = (workspace: AdminWorkspaceRow) => ({
  id: workspace.id,
  name: workspace.name,
  slug: workspace.slug,
  ownerId: workspace.ownerId,
  owner: workspace.owner,
  memberCount: workspace._count.members,
  projectCount: workspace._count.projects,
  createdAt: workspace.createdAt,
});

@Injectable()
export class AdminWorkspaceService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly auditService: AuditService,
    private readonly billingService: BillingService,
    private readonly workspaceRepository: WorkspaceRepository,
  ) {}

  async list(params: {
    query?: string;
    ownerId?: string;
    page: number;
    pageSize: number;
    sortBy?: 'createdAt' | 'name';
    sortDir?: 'asc' | 'desc';
  }) {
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
        orderBy: { [params.sortBy ?? 'createdAt']: params.sortDir ?? 'desc' },
        skip: (params.page - 1) * params.pageSize,
        take: params.pageSize,
      }),
      this.prismaService.workspace.count({ where }),
    ]);
    return { items: rows.map(toAdminWorkspace), total, page: params.page, pageSize: params.pageSize };
  }

  async detail(id: string) {
    const workspace = await this.prismaService.workspace.findUnique({
      where: { id },
      select: adminWorkspaceSelect,
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    return toAdminWorkspace(workspace);
  }

  async transferOwnership(actor: AdminActor, id: string, newOwnerUserId: string) {
    const workspace = await this.prismaService.workspace.findUnique({
      where: { id },
      select: { ownerId: true },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    if (workspace.ownerId === newOwnerUserId) throw AlreadyWorkspaceOwnerException;

    await this.workspaceRepository.transferOwnership(id, workspace.ownerId, newOwnerUserId);
    await this.auditService.log(actor, 'workspace.transfer_ownership', 'workspace', id, {
      previousOwnerId: workspace.ownerId,
      newOwnerUserId,
    });
    return this.detail(id);
  }

  async remove(actor: AdminActor, id: string) {
    // Cancel any live provider subscription BEFORE the cascade delete orphans it (the provider would keep
    // charging). A provider failure throws and aborts the deletion.
    await this.billingService.cancelEntitySubscriptionAtProvider(BillingEntityType.WORKSPACE, id);

    await this.prismaService.workspace.delete({ where: { id } });
    await this.auditService.log(actor, 'workspace.delete', 'workspace', id);
    return { message: 'Workspace deleted' };
  }
}
