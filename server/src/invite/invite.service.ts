import { HttpException, Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { addDays } from 'date-fns';
import type { Invite } from 'generated/prisma/client';
import envConfig from 'src/shared/config';
import { ProjectMemberRole } from 'src/shared/constants/project.constants';
import { WorkspaceRole } from 'src/shared/constants/workspace.constants';
import { isUniqueViolation } from 'src/shared/prisma-error.helper';
import {
  DEFAULT_LINK_ROLE,
  EMAIL_INVITE_TTL_DAYS,
  INVITE_TOKEN_BYTES,
  InviteStatus,
  LINK_INVITE_TTL_DAYS,
} from './invite.constants';
import {
  InviteAlreadyAcceptedException,
  InviteEmailMismatchException,
  InviteNotFoundException,
} from './invite.error';
import { InviteRepository, type InviteScope } from './invite.repo';

export interface EmailInviteRequest {
  scope: InviteScope;
  email: string;
  role: WorkspaceRole;
  invitedBy: string;
  pendingError: HttpException;
}

const isInviteExpired = (invite: Invite): boolean =>
  invite.expiresAt !== null && invite.expiresAt.getTime() < Date.now();

const generateInviteToken = (): string => randomBytes(INVITE_TOKEN_BYTES).toString('hex');

const expiryFromNow = (ttlDays: number): Date => addDays(new Date(), ttlDays);

const assertInviteUsable = (invite: Invite | null): Invite => {
  if (!invite || invite.status === InviteStatus.REVOKED) throw InviteNotFoundException;
  if (isInviteExpired(invite)) throw InviteNotFoundException;
  if (!invite.isLink && invite.status === InviteStatus.ACCEPTED) throw InviteAlreadyAcceptedException;
  return invite;
};

const toProjectMemberRole = (role: WorkspaceRole): ProjectMemberRole =>
  role === WorkspaceRole.EDITOR ? ProjectMemberRole.EDITOR : ProjectMemberRole.COMMENTER;

@Injectable()
export class InviteService {
  constructor(private readonly inviteRepository: InviteRepository) {}

  async accept(token: string, userId: string) {
    const invite = assertInviteUsable(await this.inviteRepository.findByToken(token));
    await this.assertEmailMatches(invite, userId);

    if (invite.workspaceId) return this.acceptWorkspaceInvite(invite, invite.workspaceId, userId);
    if (invite.projectId) return this.acceptProjectInvite(invite, invite.projectId, userId);
    throw InviteNotFoundException;
  }

  async issueEmailInvite(request: EmailInviteRequest): Promise<Invite> {
    const { scope, email, role, invitedBy, pendingError } = request;
    const pending = await this.inviteRepository.findPendingEmailInvite(scope, email);
    if (!pending) {
      return this.inviteRepository.create({
        ...scope,
        email,
        role,
        token: generateInviteToken(),
        isLink: false,
        invitedBy,
        expiresAt: expiryFromNow(EMAIL_INVITE_TTL_DAYS),
      });
    }
    if (!isInviteExpired(pending)) throw pendingError;
    return this.inviteRepository.refresh(pending.id, {
      token: generateInviteToken(),
      expiresAt: expiryFromNow(EMAIL_INVITE_TTL_DAYS),
      role,
    });
  }

  async getOrCreateLink(scope: InviteScope, role: WorkspaceRole | undefined, invitedBy: string) {
    const link = await this.ensureActiveLink(scope, role, invitedBy);
    return {
      token: link.token,
      url: `${envConfig.FRONTEND_URL}/invite/${link.token}`,
      role: link.role,
    };
  }

  listPendingEmailInvites(scope: InviteScope): Promise<Invite[]> {
    return this.inviteRepository.findPendingEmailInvites(scope);
  }

  private async assertEmailMatches(invite: Invite, userId: string): Promise<void> {
    if (invite.isLink || !invite.email) return;
    const user = await this.inviteRepository.findUserEmail(userId);
    if (!user || user.email.toLowerCase() !== invite.email.toLowerCase()) {
      throw InviteEmailMismatchException;
    }
  }

  private async markAcceptedUnlessLink(invite: Invite, userId: string): Promise<void> {
    if (invite.isLink) return;
    await this.inviteRepository.markAccepted(invite.id, userId);
  }

  private async acceptWorkspaceInvite(invite: Invite, workspaceId: string, userId: string) {
    await this.inviteRepository.upsertWorkspaceMember({ workspaceId, userId, role: invite.role });
    await this.markAcceptedUnlessLink(invite, userId);
    return {
      type: 'workspace' as const,
      workspaceId,
      projectId: null,
      slug: null,
    };
  }

  private async acceptProjectInvite(invite: Invite, projectId: string, userId: string) {
    await this.inviteRepository.upsertProjectMember({
      projectId,
      userId,
      role: toProjectMemberRole(invite.role),
    });
    await this.markAcceptedUnlessLink(invite, userId);
    const project = await this.inviteRepository.findProjectSlug(projectId);
    return {
      type: 'project' as const,
      workspaceId: null,
      projectId,
      slug: project?.slug ?? null,
    };
  }

  private async ensureActiveLink(
    scope: InviteScope,
    role: WorkspaceRole | undefined,
    invitedBy: string,
  ): Promise<Invite> {
    const link = await this.inviteRepository.findPendingLink(scope);
    if (!link) return this.createLink(scope, role, invitedBy);
    if (isInviteExpired(link)) {
      return this.inviteRepository.refresh(link.id, {
        token: generateInviteToken(),
        expiresAt: expiryFromNow(LINK_INVITE_TTL_DAYS),
        ...(role ? { role } : {}),
      });
    }
    if (role && link.role !== role) return this.inviteRepository.updateRole(link.id, role);
    return link;
  }

  private async createLink(
    scope: InviteScope,
    role: WorkspaceRole | undefined,
    invitedBy: string,
  ): Promise<Invite> {
    try {
      return await this.inviteRepository.create({
        ...scope,
        email: null,
        role: role ?? DEFAULT_LINK_ROLE,
        token: generateInviteToken(),
        isLink: true,
        invitedBy,
        expiresAt: expiryFromNow(LINK_INVITE_TTL_DAYS),
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        const existing = await this.inviteRepository.findPendingLink(scope);
        if (existing) return existing;
      }
      throw error;
    }
  }
}
