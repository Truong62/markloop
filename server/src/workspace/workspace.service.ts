import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { addDays } from 'date-fns';
import type { Invite, WorkspaceRole } from 'generated/prisma/client';
import { ActivityService } from 'src/activity/activity.service';
import { InviteService } from 'src/invite/invite.service';
import envConfig from 'src/shared/config';
import { SharedUserRepository } from 'src/shared/repository/sharedUser.repo';
import {
  AlreadyWorkspaceOwnerException,
  CannotModifyOwnerException,
  EmailInvitePendingException,
  MemberAlreadyExistsException,
  OwnerCannotLeaveWorkspaceException,
  SlugAlreadyExistsException,
  WorkspaceForbiddenException,
  WorkspaceMemberNotFoundException,
  WorkspaceNotFoundException,
} from './workspace.error';
import type {
  CreateWorkspaceBodyType,
  InviteMemberBodyType,
  TransferOwnershipBodyType,
  UpdateMemberRoleBodyType,
  UpdateWorkspaceBodyType,
  WorkspaceListQuery,
} from './workspace.model';
import { WorkspaceRepository, type WorkspaceWithMembers } from './workspace.repo';

const DEFAULT_LINK_ROLE: WorkspaceRole = 'COMMENTER';

// Bound leaked invites: email invites die after 7 days, shareable links after 30 (invite.service enforces expiresAt).
const EMAIL_INVITE_TTL_DAYS = 7;
const LINK_INVITE_TTL_DAYS = 30;

const isInviteExpired = (invite: Invite) =>
  invite.expiresAt !== null && invite.expiresAt.getTime() < Date.now();

const isUniqueViolation = (e: unknown) =>
  !!e && typeof e === 'object' && 'code' in e && (e as { code?: string }).code === 'P2002';

@Injectable()
export class WorkspaceService {
  constructor(
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly sharedUserRepository: SharedUserRepository,
    private readonly inviteService: InviteService,
    private readonly activityService: ActivityService,
  ) {}

  private toResponse(workspace: WorkspaceWithMembers) {
    const { _count, ...rest } = workspace;
    return { ...rest, projectCount: _count.projects };
  }

  private async getOwnedWorkspaceOrThrow(id: string, userId: string) {
    const workspace = await this.workspaceRepository.findById(id);
    if (!workspace) throw WorkspaceNotFoundException;
    if (workspace.ownerId !== userId) throw WorkspaceForbiddenException;
    return workspace;
  }

  async list(userId: string, query: WorkspaceListQuery) {
    const { rows, total } = await this.workspaceRepository.findPageForUser(userId, query);
    const { page, limit } = query;
    return {
      data: rows.map((w) => this.toResponse(w)),
      meta: { page, limit, total, hasMore: page * limit < total },
    };
  }

  async getById(id: string, userId: string) {
    const workspace = await this.workspaceRepository.findById(id);
    if (!workspace) throw WorkspaceNotFoundException;
    const isMember = workspace.members.some((m) => m.userId === userId);
    if (!isMember) throw WorkspaceForbiddenException;
    return this.toResponse(workspace);
  }

  async create(body: CreateWorkspaceBodyType, userId: string) {
    const existing = await this.workspaceRepository.findBySlug(body.slug);
    if (existing) throw SlugAlreadyExistsException;

    const workspace = await this.workspaceRepository.create({
      name: body.name,
      slug: body.slug,
      description: body.description,
      ownerId: userId,
    });
    this.activityService.log(userId, 'workspace.create', {
      targetType: 'workspace',
      targetId: workspace.id,
    });
    return this.toResponse(workspace);
  }

  async update(id: string, body: UpdateWorkspaceBodyType, userId: string) {
    await this.getOwnedWorkspaceOrThrow(id, userId);
    const workspace = await this.workspaceRepository.update(id, body);
    return this.toResponse(workspace);
  }

  async delete(id: string, userId: string) {
    await this.getOwnedWorkspaceOrThrow(id, userId);
    await this.workspaceRepository.delete(id);
    return { message: 'Workspace deleted' };
  }

  async inviteMember(id: string, body: InviteMemberBodyType, userId: string) {
    await this.getOwnedWorkspaceOrThrow(id, userId);

    const user = await this.sharedUserRepository.findUnique({ email: body.email });

    if (user) {
      const existing = await this.workspaceRepository.findMember(id, user.id);
      if (existing) throw MemberAlreadyExistsException;

      try {
        const member = await this.workspaceRepository.createMember({
          workspaceId: id,
          userId: user.id,
          role: body.role,
        });
        return { member, invite: null };
      } catch (e) {
        if (e && typeof e === 'object' && 'code' in e && (e as { code?: string }).code === 'P2002') {
          throw MemberAlreadyExistsException;
        }
        throw e;
      }
    }

    const pending = await this.workspaceRepository.findPendingEmailInvite(id, body.email);
    if (pending) {
      // An expired pending invite must not block re-inviting — rotate it instead of throwing.
      if (!isInviteExpired(pending)) throw EmailInvitePendingException;
      const invite = await this.workspaceRepository.refreshInvite(pending.id, {
        token: this.generateToken(),
        expiresAt: addDays(new Date(), EMAIL_INVITE_TTL_DAYS),
        role: body.role,
      });
      return { member: null, invite };
    }

    const invite = await this.workspaceRepository.createInvite({
      workspaceId: id,
      email: body.email,
      role: body.role,
      token: this.generateToken(),
      isLink: false,
      invitedBy: userId,
      expiresAt: addDays(new Date(), EMAIL_INVITE_TTL_DAYS),
    });
    return { member: null, invite };
  }

  async getOrCreateWorkspaceLink(id: string, body: { role?: WorkspaceRole }, userId: string) {
    await this.getOwnedWorkspaceOrThrow(id, userId);

    const link = await this.ensureActiveLink(id, body.role, userId);
    return {
      token: link.token,
      url: `${envConfig.FRONTEND_URL}/invite/${link.token}`,
      role: link.role,
    };
  }

  private async ensureActiveLink(
    workspaceId: string,
    role: WorkspaceRole | undefined,
    userId: string,
  ): Promise<Invite> {
    let link = await this.workspaceRepository.findLinkInvite(workspaceId);
    if (link) {
      // Expired link → mint a fresh one by rotating token + expiry in place.
      if (isInviteExpired(link)) {
        return this.workspaceRepository.refreshInvite(link.id, {
          token: this.generateToken(),
          expiresAt: addDays(new Date(), LINK_INVITE_TTL_DAYS),
          ...(role ? { role } : {}),
        });
      }
      if (role && link.role !== role) {
        link = await this.workspaceRepository.updateInviteRole(link.id, role);
      }
      return link;
    }

    try {
      return await this.workspaceRepository.createInvite({
        workspaceId,
        email: null,
        role: role ?? DEFAULT_LINK_ROLE,
        token: this.generateToken(),
        isLink: true,
        invitedBy: userId,
        expiresAt: addDays(new Date(), LINK_INVITE_TTL_DAYS),
      });
    } catch (e) {
      // Lost the findFirst-then-create race: the partial unique index ("one pending link per workspace",
      // see migration add_partial_unique_indexes) rejected the duplicate → reuse the winner's link.
      if (isUniqueViolation(e)) {
        const existing = await this.workspaceRepository.findLinkInvite(workspaceId);
        if (existing) return existing;
      }
      throw e;
    }
  }

  async listPendingInvites(id: string, userId: string) {
    await this.getOwnedWorkspaceOrThrow(id, userId);
    const data = await this.workspaceRepository.findPendingInvites(id);
    return { data };
  }

  // Single source of truth for invite acceptance (revoked/expired/already-accepted/email-match + member upsert)
  // lives in InviteService, which handles both workspace and project invites. Delegate so the two endpoints
  // (/invites/accept and /workspaces/invites/accept) can't drift.
  acceptInvite(token: string, userId: string) {
    return this.inviteService.accept(token, userId);
  }

  private generateToken() {
    return randomBytes(18).toString('hex');
  }

  async updateMemberRole(id: string, memberUserId: string, body: UpdateMemberRoleBodyType, userId: string) {
    await this.getOwnedWorkspaceOrThrow(id, userId);

    const member = await this.workspaceRepository.findMember(id, memberUserId);
    if (!member) throw WorkspaceMemberNotFoundException;
    if (member.role === 'OWNER') throw CannotModifyOwnerException;

    return this.workspaceRepository.updateMemberRole(member.id, body.role);
  }

  async transferOwnership(id: string, body: TransferOwnershipBodyType, userId: string) {
    const workspace = await this.getOwnedWorkspaceOrThrow(id, userId);
    if (workspace.ownerId === body.newOwnerUserId) throw AlreadyWorkspaceOwnerException;

    const updated = await this.workspaceRepository.transferOwnership(id, userId, body.newOwnerUserId);
    this.activityService.log(userId, 'workspace.transfer_ownership', {
      targetType: 'workspace',
      targetId: id,
      metadata: { newOwnerUserId: body.newOwnerUserId },
    });
    return this.toResponse(updated);
  }

  async leave(id: string, userId: string) {
    const workspace = await this.workspaceRepository.findById(id);
    if (!workspace) throw WorkspaceNotFoundException;
    const member = workspace.members.find((m) => m.userId === userId);
    if (!member) throw WorkspaceMemberNotFoundException;
    if (workspace.ownerId === userId) throw OwnerCannotLeaveWorkspaceException;

    await this.workspaceRepository.deleteMember(member.id);
    this.activityService.log(userId, 'workspace.leave', { targetType: 'workspace', targetId: id });
    return { message: 'Left workspace' };
  }

  async removeMember(id: string, memberUserId: string, userId: string) {
    await this.getOwnedWorkspaceOrThrow(id, userId);

    const member = await this.workspaceRepository.findMember(id, memberUserId);
    if (!member) throw WorkspaceMemberNotFoundException;
    if (member.role === 'OWNER') throw CannotModifyOwnerException;

    await this.workspaceRepository.deleteMember(member.id);
    return { message: 'Member removed' };
  }
}
