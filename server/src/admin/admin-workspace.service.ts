import { Injectable, NotFoundException } from '@nestjs/common';
import { BillingService } from 'src/billing/billing.service';
import { BillingEntityType } from 'src/shared/constants/plan.constants';
import { AlreadyWorkspaceOwnerException, NewOwnerNotMemberException } from 'src/workspace/workspace.error';
import { WorkspaceRepository } from 'src/workspace/workspace.repo';
import type { AdminActor } from './admin-actor.decorator';
import { toPage } from './admin-pagination';
import { AdminWorkspaceRepo, type AdminWorkspaceRow } from './admin-workspace.repo';
import type { AdminWorkspaceListQueryDTO } from './admin.dto';
import { AuditService } from './audit.service';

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
    private readonly adminWorkspaceRepo: AdminWorkspaceRepo,
    private readonly auditService: AuditService,
    private readonly billingService: BillingService,
    private readonly workspaceRepository: WorkspaceRepository,
  ) {}

  async list(params: AdminWorkspaceListQueryDTO) {
    const { rows, total } = await this.adminWorkspaceRepo.findMany(params);
    return toPage(rows.map(toAdminWorkspace), total, params);
  }

  async getDetail(id: string) {
    const workspace = await this.adminWorkspaceRepo.findById(id);
    if (!workspace) throw new NotFoundException('Workspace not found');
    return toAdminWorkspace(workspace);
  }

  async transferOwnership(actor: AdminActor, id: string, newOwnerUserId: string) {
    const workspace = await this.adminWorkspaceRepo.findOwnerId(id);
    if (!workspace) throw new NotFoundException('Workspace not found');
    if (workspace.ownerId === newOwnerUserId) throw AlreadyWorkspaceOwnerException;

    const updated = await this.workspaceRepository.transferOwnership(id, workspace.ownerId, newOwnerUserId);
    if (!updated) throw NewOwnerNotMemberException;
    await this.auditService.log(actor, 'workspace.transfer_ownership', 'workspace', id, {
      previousOwnerId: workspace.ownerId,
      newOwnerUserId,
    });
    return this.getDetail(id);
  }

  async remove(actor: AdminActor, id: string) {
    await this.billingService.cancelEntitySubscriptionAtProvider(BillingEntityType.WORKSPACE, id);

    await this.workspaceRepository.delete(id);
    await this.auditService.log(actor, 'workspace.delete', 'workspace', id);
    return { message: 'Workspace deleted' };
  }
}
