import { Injectable } from '@nestjs/common';
import type { Invite, Prisma, Workspace, WorkspaceMember, WorkspaceRole } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { userPublicSelect } from 'src/shared/repository/select';
import { NewOwnerNotMemberException } from './workspace.error';
import type { WorkspaceListQuery } from './workspace.model';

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
    take: 4,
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
          create: { userId: data.ownerId, role: 'OWNER' },
        },
      },
      include: workspaceInclude,
    });
  }

  findManyForUser(userId: string): Promise<WorkspaceWithMembers[]> {
    return this.prismaService.workspace.findMany({
      where: { members: { some: { userId } } },
      include: workspaceInclude,
      orderBy: { updatedAt: 'desc' },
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
  ): Promise<WorkspaceWithMembers> {
    return this.prismaService.$transaction(async (tx) => {
      const targetMember = await tx.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId, userId: newOwnerId } },
      });
      if (!targetMember) throw NewOwnerNotMemberException;
      await tx.workspaceMember.update({ where: { id: targetMember.id }, data: { role: 'OWNER' } });
      await tx.workspaceMember.update({
        where: { workspaceId_userId: { workspaceId, userId: currentOwnerId } },
        data: { role: 'EDITOR' },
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

  upsertMember(data: { workspaceId: string; userId: string; role: WorkspaceRole }): Promise<WorkspaceMember> {
    return this.prismaService.workspaceMember.upsert({
      where: { workspaceId_userId: { workspaceId: data.workspaceId, userId: data.userId } },
      create: data,
      update: {},
    });
  }

  updateMemberRole(id: string, role: WorkspaceRole): Promise<WorkspaceMember> {
    return this.prismaService.workspaceMember.update({ where: { id }, data: { role } });
  }

  deleteMember(id: string): Promise<WorkspaceMember> {
    return this.prismaService.workspaceMember.delete({ where: { id } });
  }

  findLinkInvite(workspaceId: string): Promise<Invite | null> {
    return this.prismaService.invite.findFirst({
      where: { workspaceId, isLink: true, status: 'pending' },
    });
  }

  findInviteByToken(token: string): Promise<Invite | null> {
    return this.prismaService.invite.findUnique({ where: { token } });
  }

  findPendingEmailInvite(workspaceId: string, email: string): Promise<Invite | null> {
    return this.prismaService.invite.findFirst({
      where: { workspaceId, email, isLink: false, status: 'pending' },
    });
  }

  findPendingInvites(workspaceId: string): Promise<Invite[]> {
    return this.prismaService.invite.findMany({
      where: { workspaceId, isLink: false, status: 'pending' },
      orderBy: { createdAt: 'desc' },
    });
  }

  createInvite(data: {
    workspaceId: string;
    email?: string | null;
    role: WorkspaceRole;
    token: string;
    isLink: boolean;
    invitedBy: string;
    expiresAt: Date;
  }): Promise<Invite> {
    return this.prismaService.invite.create({ data });
  }

  updateInviteRole(id: string, role: WorkspaceRole): Promise<Invite> {
    return this.prismaService.invite.update({ where: { id }, data: { role } });
  }

  // Rotate an expired invite in place (new token + expiry) instead of creating a second row — keeps the
  // "one pending link per workspace" partial unique index satisfied.
  refreshInvite(id: string, data: { token: string; expiresAt: Date; role?: WorkspaceRole }): Promise<Invite> {
    return this.prismaService.invite.update({ where: { id }, data });
  }

  markInviteAccepted(id: string, acceptedUserId: string): Promise<Invite> {
    return this.prismaService.invite.update({
      where: { id },
      data: { status: 'accepted', acceptedUserId, acceptedAt: new Date() },
    });
  }
}
