import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { BillingService } from 'src/billing/billing.service';
import { BillingEntityType } from 'src/shared/constants/plan.constants';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { TokenService } from 'src/shared/service/token.service';
import { keyToPublicUrl } from 'src/storage/object-url';
import type { AdminActor } from './admin-actor.decorator';
import { toPage } from './admin-pagination';
import { AdminUserRepo, type AdminUserDetailRow, type AdminUserRow } from './admin-user.repo';
import type { AdminUpdateUserDTO, AdminUserListQueryDTO } from './admin.dto';
import { AuditService } from './audit.service';

const IMPERSONATION_TOKEN_TTL = '30m';
const IMPERSONATION_DEVICE_ID = 'impersonation';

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

  async list(params: AdminUserListQueryDTO) {
    const { rows, total } = await this.adminUserRepo.findMany(params);
    return toPage(rows.map(toAdminUser), total, params);
  }

  async getDetail(id: string) {
    const user = await this.adminUserRepo.findById(id);
    if (!user) throw new NotFoundException('User not found');
    const lastSeen = await this.adminUserRepo.findLastSeen(id);
    return toAdminUserDetail(user, lastSeen);
  }

  async update(actor: AdminActor, id: string, data: AdminUpdateUserDTO) {
    const user = await this.adminUserRepo.update(id, data);
    await this.auditService.log(actor, 'user.update', 'user', id, { ...data });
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
    if (target.role.name === ROLE_NAME.ADMIN) {
      throw new ForbiddenException('Cannot impersonate an admin account');
    }

    const activeDeviceId = await this.adminUserRepo.findActiveDeviceId(targetId);
    const accessToken = this.tokenService.signAccessToken(
      {
        userId: target.id,
        deviceId: activeDeviceId ?? IMPERSONATION_DEVICE_ID,
        roleId: target.roleId,
        roleName: target.role.name,
      },
      IMPERSONATION_TOKEN_TTL,
    );

    await this.auditService.log(actor, 'user.impersonate', 'user', targetId, { impersonatedBy: actor.id });
    return { accessToken };
  }
}
