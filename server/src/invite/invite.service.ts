import { Injectable } from '@nestjs/common';
import type { ProjectMemberRole } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  InviteAlreadyAcceptedException,
  InviteEmailMismatchException,
  InviteNotFoundException,
} from './invite.error';

@Injectable()
export class InviteService {
  constructor(private readonly prismaService: PrismaService) {}

  async accept(token: string, userId: string) {
    const invite = await this.prismaService.invite.findUnique({ where: { token } });
    if (!invite || invite.status === 'revoked') throw InviteNotFoundException;
    // Expired invite/link → treat as not found (the error message already says "or has expired").
    if (invite.expiresAt && invite.expiresAt.getTime() < Date.now()) throw InviteNotFoundException;
    if (!invite.isLink && invite.status === 'accepted') {
      throw InviteAlreadyAcceptedException;
    }
    if (!invite.isLink && invite.email) {
      const user = await this.prismaService.user.findUnique({
        where: { id: userId },
        select: { email: true },
      });
      if (!user || user.email.toLowerCase() !== invite.email.toLowerCase()) {
        throw InviteEmailMismatchException;
      }
    }

    const markAccepted = async () => {
      if (!invite.isLink) {
        await this.prismaService.invite.update({
          where: { id: invite.id },
          data: { status: 'accepted', acceptedUserId: userId, acceptedAt: new Date() },
        });
      }
    };

    if (invite.workspaceId) {
      await this.prismaService.workspaceMember.upsert({
        where: { workspaceId_userId: { workspaceId: invite.workspaceId, userId } },
        create: { workspaceId: invite.workspaceId, userId, role: invite.role },
        update: {},
      });
      await markAccepted();
      return {
        type: 'workspace' as const,
        workspaceId: invite.workspaceId,
        projectId: null,
        slug: null,
      };
    }

    if (invite.projectId) {
      const role: ProjectMemberRole = invite.role === 'EDITOR' ? 'EDITOR' : 'COMMENTER';
      await this.prismaService.projectMember.upsert({
        where: { projectId_userId: { projectId: invite.projectId, userId } },
        create: { projectId: invite.projectId, userId, role },
        update: {},
      });
      await markAccepted();
      const project = await this.prismaService.project.findUnique({
        where: { id: invite.projectId },
        select: { slug: true },
      });
      return {
        type: 'project' as const,
        workspaceId: null,
        projectId: invite.projectId,
        slug: project?.slug ?? null,
      };
    }

    throw InviteNotFoundException;
  }
}
