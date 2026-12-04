import { Injectable } from '@nestjs/common';
import type { WorkspaceMember } from 'generated/prisma/client';
import { ActivityService } from 'src/activity/activity.service';
import { InviteService } from 'src/invite/invite.service';
import { WorkspaceRole } from 'src/shared/constants/workspace.constants';
import { buildListMeta } from 'src/shared/models/pagination.model';
import { isUniqueViolation } from 'src/shared/prisma-error.helper';
import { SharedUserRepository } from 'src/shared/repository/sharedUser.repo';
import {
  AlreadyWorkspaceOwnerException,
  CannotModifyOwnerException,
  EmailInvitePendingException,
  MemberAlreadyExistsException,
  NewOwnerNotMemberException,
  OwnerCannotLeaveWorkspaceException,
  SlugAlreadyExistsException,
  WorkspaceForbiddenException,
  WorkspaceMemberNotFoundException,
  WorkspaceNotFoundException,
} from './workspace.error';
import type {
  CreateLinkBodyType,
  CreateWorkspaceBodyType,
  InviteMemberBodyType,
  TransferOwnershipBodyType,
  UpdateMemberRoleBodyType,
  UpdateWorkspaceBodyType,
  WorkspaceListQuery,
} from './workspace.model';
import { WorkspaceRepository, type WorkspaceWithMembers } from './workspace.repo';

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
    return {
      data: rows.map((workspace) => this.toResponse(workspace)),
      meta: buildListMeta(query.page, query.limit, total),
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
    await this.activityService.log(userId, 'workspace.create', {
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
      const member = await this.addMember(id, user.id, body.role);
      return { member, invite: null };
    }

    const invite = await this.inviteService.issueEmailInvite({
      scope: { workspaceId: id },
      email: body.email,
      role: body.role,
      invitedBy: userId,
      pendingError: EmailInvitePendingException,
    });
    return { member: null, invite };
  }

  private async addMember(
    workspaceId: string,
    memberUserId: string,
    role: WorkspaceRole,
  ): Promise<WorkspaceMember> {
    const existing = await this.workspaceRepository.findMember(workspaceId, memberUserId);
    if (existing) throw MemberAlreadyExistsException;

    try {
      return await this.workspaceRepository.createMember({ workspaceId, userId: memberUserId, role });
    } catch (error) {
      if (isUniqueViolation(error)) throw MemberAlreadyExistsException;
      throw error;
    }
  }

  async getOrCreateWorkspaceLink(id: string, body: CreateLinkBodyType, userId: string) {
    await this.getOwnedWorkspaceOrThrow(id, userId);
    return this.inviteService.getOrCreateLink({ workspaceId: id }, body.role, userId);
  }

  async listPendingInvites(id: string, userId: string) {
    await this.getOwnedWorkspaceOrThrow(id, userId);
    const data = await this.inviteService.listPendingEmailInvites({ workspaceId: id });
    return { data };
  }

  // Single source of truth for invite acceptance (revoked/expired/already-accepted/email-match + member upsert)
  // lives in InviteService, which handles both workspace and project invites. Delegate so the two endpoints
  // (/invites/accept and /workspaces/invites/accept) can't drift.
  acceptInvite(token: string, userId: string) {
    return this.inviteService.accept(token, userId);
  }

  private async getModifiableMemberOrThrow(id: string, memberUserId: string, userId: string) {
    await this.getOwnedWorkspaceOrThrow(id, userId);
    const member = await this.workspaceRepository.findMember(id, memberUserId);
    if (!member) throw WorkspaceMemberNotFoundException;
    if (member.role === WorkspaceRole.OWNER) throw CannotModifyOwnerException;
    return member;
  }

  async updateMemberRole(id: string, memberUserId: string, body: UpdateMemberRoleBodyType, userId: string) {
    const member = await this.getModifiableMemberOrThrow(id, memberUserId, userId);
    return this.workspaceRepository.updateMemberRole(member.id, body.role);
  }

  async transferOwnership(id: string, body: TransferOwnershipBodyType, userId: string) {
    const workspace = await this.getOwnedWorkspaceOrThrow(id, userId);
    if (workspace.ownerId === body.newOwnerUserId) throw AlreadyWorkspaceOwnerException;

    const updated = await this.workspaceRepository.transferOwnership(id, userId, body.newOwnerUserId);
    if (!updated) throw NewOwnerNotMemberException;
    await this.activityService.log(userId, 'workspace.transfer_ownership', {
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
    await this.activityService.log(userId, 'workspace.leave', { targetType: 'workspace', targetId: id });
    return { message: 'Left workspace' };
  }

  async removeMember(id: string, memberUserId: string, userId: string) {
    const member = await this.getModifiableMemberOrThrow(id, memberUserId, userId);
    await this.workspaceRepository.deleteMember(member.id);
    return { message: 'Member removed' };
  }
}
