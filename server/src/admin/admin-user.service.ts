import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { UserStatus } from 'generated/prisma/client';
import { BillingService } from 'src/billing/billing.service';
import { BillingEntityType } from 'src/shared/constants/plan.constants';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { TokenService } from 'src/shared/service/token.service';
import { keyToPublicUrl } from 'src/storage/object-url';
import { AdminUserRepo, type AdminUserDetailRow, type AdminUserRow } from './admin-user.repo';
import { AuditService, type AdminActor } from './audit.service';

const toAdminUser = (user: AdminUserRow) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  avatar: keyToPublicUrl(user.avatar),
  status: user.status,
  roleId: user.roleId,
  roleName: user.role.name,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

const toAdminUserDetail = (user: AdminUserDetailRow, lastSeen: Date | null) => ({
  ...toAdminUser(user),
  projectCount: user._count.ownedProjects,
  workspaceCount: user._count.ownedWorkspaces,
  pinCount: user._count.pins,
  commentCount: user._count.pinComments,
  apiKeyCount: user._count.apiKeys,
  subscriptionTier: user.subscription?.tier ?? null,
  subscriptionStatus: user.subscription?.status ?? null,
  lastSeen,
});

@Injectable()
export class AdminUserService {
  constructor(
    private readonly adminUserRepo: AdminUserRepo,
    private readonly auditService: AuditService,
    private readonly tokenService: TokenService,
    private readonly billingService: BillingService,
  ) {}

  async list(params: {
    query?: string;
    status?: string;
    roleId?: string;
    page: number;
    pageSize: number;
    sortBy?: 'createdAt' | 'email' | 'name' | 'status';
    sortDir?: 'asc' | 'desc';
  }) {
    const { rows, total } = await this.adminUserRepo.findMany(params);
    return { items: rows.map(toAdminUser), total, page: params.page, pageSize: params.pageSize };
  }

  async detail(id: string) {
    const user = await this.adminUserRepo.findById(id);
    if (!user) throw new NotFoundException('User not found');
    const lastSeen = await this.adminUserRepo.findLastSeen(id);
    return toAdminUserDetail(user, lastSeen);
  }

  async update(actor: AdminActor, id: string, data: { status?: UserStatus; roleId?: string }) {
    const user = await this.adminUserRepo.update(id, data);
    await this.auditService.log(actor, 'user.update', 'user', id, data);
    return toAdminUser(user);
  }

  async remove(actor: AdminActor, id: string) {
    // Workspace.ownerId has no cascade (Restrict) — deleting an owner would 500 with P2003. Surface a
    // clear 409 listing the blockers instead.
    const ownedWorkspaces = await this.adminUserRepo.findOwnedWorkspaces(id);
    if (ownedWorkspaces.length > 0) {
      throw new ConflictException({
        message: `User owns ${ownedWorkspaces.length} workspace(s) — transfer or delete them first`,
        workspaces: ownedWorkspaces,
      });
    }

    // Cancel any live provider subscription BEFORE the cascade delete orphans it (the provider would keep
    // charging). A provider failure throws and aborts the deletion.
    await this.billingService.cancelEntitySubscriptionAtProvider(BillingEntityType.USER, id);

    await this.adminUserRepo.delete(id);
    await this.auditService.log(actor, 'user.delete', 'user', id);
    return { message: 'User deleted' };
  }

  async impersonate(actor: AdminActor, targetId: string) {
    const target = await this.adminUserRepo.findById(targetId);
    if (!target) throw new NotFoundException('User not found');
    // Never impersonate another admin — that would let one admin silently act as any other admin.
    if (target.role.name === ROLE_NAME.ADMIN) {
      throw new ForbiddenException('Cannot impersonate an admin account');
    }

    const device = await this.adminUserRepo.findActiveDeviceId(targetId);
    // Short-lived token so an impersonation session can't outlive its purpose.
    const accessToken = this.tokenService.signAccessToken(
      {
        userId: target.id,
        deviceId: device?.id ?? 'impersonation',
        roleId: target.roleId,
        roleName: target.role.name,
      },
      '30m',
    );

    // Record who impersonated whom for the audit trail (actions taken are otherwise attributed to the target).
    await this.auditService.log(actor, 'user.impersonate', 'user', targetId, { impersonatedBy: actor.id });
    return { accessToken };
  }
}
