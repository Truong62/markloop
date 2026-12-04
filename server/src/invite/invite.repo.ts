import { Injectable } from '@nestjs/common';
import type {
  Invite,
  ProjectMember,
  ProjectMemberRole,
  WorkspaceMember,
  WorkspaceRole,
} from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { InviteStatus } from './invite.constants';

export type InviteScope = { projectId: string } | { workspaceId: string };

export type CreateInviteData = InviteScope & {
  email: string | null;
  role: WorkspaceRole;
  token: string;
  isLink: boolean;
  invitedBy: string;
  expiresAt: Date;
};

@Injectable()
export class InviteRepository {
  constructor(private readonly prismaService: PrismaService) {}

  findByToken(token: string): Promise<Invite | null> {
    return this.prismaService.invite.findUnique({ where: { token } });
  }

  findPendingLink(scope: InviteScope): Promise<Invite | null> {
    return this.prismaService.invite.findFirst({
      where: { ...scope, isLink: true, status: InviteStatus.PENDING },
    });
  }

  findPendingEmailInvite(scope: InviteScope, email: string): Promise<Invite | null> {
    return this.prismaService.invite.findFirst({
      where: { ...scope, email, isLink: false, status: InviteStatus.PENDING },
    });
  }

  findPendingEmailInvites(scope: InviteScope): Promise<Invite[]> {
    return this.prismaService.invite.findMany({
      where: { ...scope, isLink: false, status: InviteStatus.PENDING },
      orderBy: { createdAt: 'desc' },
    });
  }

  create(data: CreateInviteData): Promise<Invite> {
    return this.prismaService.invite.create({ data });
  }

  updateRole(id: string, role: WorkspaceRole): Promise<Invite> {
    return this.prismaService.invite.update({ where: { id }, data: { role } });
  }

  refresh(id: string, data: { token: string; expiresAt: Date; role?: WorkspaceRole }): Promise<Invite> {
    return this.prismaService.invite.update({ where: { id }, data });
  }

  markAccepted(id: string, acceptedUserId: string): Promise<Invite> {
    return this.prismaService.invite.update({
      where: { id },
      data: { status: InviteStatus.ACCEPTED, acceptedUserId, acceptedAt: new Date() },
    });
  }

  findUserEmail(userId: string): Promise<{ email: string } | null> {
    return this.prismaService.user.findUnique({ where: { id: userId }, select: { email: true } });
  }

  findProjectSlug(projectId: string): Promise<{ slug: string } | null> {
    return this.prismaService.project.findUnique({ where: { id: projectId }, select: { slug: true } });
  }

  upsertWorkspaceMember(data: {
    workspaceId: string;
    userId: string;
    role: WorkspaceRole;
  }): Promise<WorkspaceMember> {
    return this.prismaService.workspaceMember.upsert({
      where: { workspaceId_userId: { workspaceId: data.workspaceId, userId: data.userId } },
      create: data,
      update: {},
    });
  }

  upsertProjectMember(data: {
    projectId: string;
    userId: string;
    role: ProjectMemberRole;
  }): Promise<ProjectMember> {
    return this.prismaService.projectMember.upsert({
      where: { projectId_userId: { projectId: data.projectId, userId: data.userId } },
      create: data,
      update: {},
    });
  }
}
