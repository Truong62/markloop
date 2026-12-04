import { Injectable } from '@nestjs/common';
import type { Prisma, Workspace, WorkspaceMember } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkspaceRole } from 'src/shared/constants/workspace.constants';
import { userPublicSelect } from 'src/shared/repository/select';
import type { WorkspaceListQuery } from './workspace.model';

const WORKSPACE_PREVIEW_PROJECT_COUNT = 4;

const workspaceInclude = {
  members: {
    include: {
      user: { select: userPublicSelect },
    },
    orderBy: { createdAt: 'asc' },
  },
  _count: { select: { projects: true } },
  projects: {
    select: { id: true, slug: true, name: true, thumbnail: true },
    orderBy: { updatedAt: 'desc' },
    take: WORKSPACE_PREVIEW_PROJECT_COUNT,
  },
} satisfies Prisma.WorkspaceInclude;

export type WorkspaceWithMembers = Prisma.WorkspaceGetPayload<{
  include: typeof workspaceInclude;
}>;

@Injectable()
export class WorkspaceRepository {
  constructor(private readonly prismaService: PrismaService) {}

  create(data: {
    name: string;
    slug: string;
    description?: string;
    ownerId: string;
  }): Promise<WorkspaceWithMembers> {
    return this.prismaService.workspace.create({
      data: {
        name: data.name,
        slug: data.slug,
        description: data.description,
        ownerId: data.ownerId,
        members: {
          create: { userId: data.ownerId, role: WorkspaceRole.OWNER },
        },
      },
      include: workspaceInclude,
    });
  }

  async findPageForUser(
    userId: string,
    query: WorkspaceListQuery,
  ): Promise<{ rows: WorkspaceWithMembers[]; total: number }> {
    const { q, sort, page, limit } = query;
    const where: Prisma.WorkspaceWhereInput = {
      members: { some: { userId } },
      ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
    };
    const orderBy: Prisma.WorkspaceOrderByWithRelationInput =
      sort === 'name' ? { name: 'asc' } : { updatedAt: 'desc' };

    const [rows, total] = await this.prismaService.$transaction([
      this.prismaService.workspace.findMany({
        where,
        include: workspaceInclude,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prismaService.workspace.count({ where }),
    ]);
    return { rows, total };
  }

  findById(id: string): Promise<WorkspaceWithMembers | null> {
    return this.prismaService.workspace.findUnique({
      where: { id },
      include: workspaceInclude,
    });
  }

  findBySlug(slug: string): Promise<Workspace | null> {
    return this.prismaService.workspace.findUnique({ where: { slug } });
  }

  update(id: string, data: { name?: string; description?: string | null }): Promise<WorkspaceWithMembers> {
    return this.prismaService.workspace.update({
      where: { id },
      data,
      include: workspaceInclude,
    });
  }

  delete(id: string): Promise<Workspace> {
    return this.prismaService.workspace.delete({ where: { id } });
  }

  // Ownership lives in TWO places (Workspace.ownerId + the OWNER member row) — one transaction keeps them
  // in sync: promote the target, demote the previous owner to EDITOR, repoint ownerId.
  transferOwnership(
    workspaceId: string,
    currentOwnerId: string,
    newOwnerId: string,
  ): Promise<WorkspaceWithMembers | null> {
    return this.prismaService.$transaction(async (tx) => {
      const targetMember = await tx.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId, userId: newOwnerId } },
      });
      if (!targetMember) return null;
      await tx.workspaceMember.update({
        where: { id: targetMember.id },
        data: { role: WorkspaceRole.OWNER },
      });
      await tx.workspaceMember.update({
        where: { workspaceId_userId: { workspaceId, userId: currentOwnerId } },
        data: { role: WorkspaceRole.EDITOR },
      });
      return tx.workspace.update({
        where: { id: workspaceId },
        data: { ownerId: newOwnerId },
        include: workspaceInclude,
      });
    });
  }

  findMember(workspaceId: string, userId: string): Promise<WorkspaceMember | null> {
    return this.prismaService.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    });
  }

  createMember(data: { workspaceId: string; userId: string; role: WorkspaceRole }): Promise<WorkspaceMember> {
    return this.prismaService.workspaceMember.create({ data });
  }

  updateMemberRole(id: string, role: WorkspaceRole): Promise<WorkspaceMember> {
    return this.prismaService.workspaceMember.update({ where: { id }, data: { role } });
  }

  deleteMember(id: string): Promise<WorkspaceMember> {
    return this.prismaService.workspaceMember.delete({ where: { id } });
  }
}
