import { Injectable, NotFoundException } from '@nestjs/common';
import type { AdminActor } from './admin-actor.decorator';
import { toPage } from './admin-pagination';
import { AdminProjectRepo, type AdminProjectRow } from './admin-project.repo';
import type { AdminProjectListQueryDTO, AdminUpdateProjectDTO } from './admin.dto';
import { AuditService } from './audit.service';

const toAdminProject = (project: AdminProjectRow) => ({
  id: project.id,
  name: project.name,
  slug: project.slug,
  sourceType: project.sourceType,
  visibility: project.visibility,
  enabled: project.enabled,
  ownerId: project.ownerId,
  owner: project.owner,
  workspaceId: project.workspaceId,
  workspace: project.workspace,
  pinCount: project._count.pins,
  versionCount: project._count.versions,
  createdAt: project.createdAt,
  updatedAt: project.updatedAt,
});

@Injectable()
export class AdminProjectService {
  constructor(
    private readonly adminProjectRepo: AdminProjectRepo,
    private readonly auditService: AuditService,
  ) {}

  async list(params: AdminProjectListQueryDTO) {
    const { rows, total } = await this.adminProjectRepo.findMany(params);
    return toPage(rows.map(toAdminProject), total, params);
  }

  async getDetail(id: string) {
    const project = await this.adminProjectRepo.findById(id);
    if (!project) throw new NotFoundException('Project not found');
    return toAdminProject(project);
  }

  async update(actor: AdminActor, id: string, data: AdminUpdateProjectDTO) {
    const project = await this.adminProjectRepo.update(id, data);
    await this.auditService.log(actor, 'project.update', 'project', id, { ...data });
    return toAdminProject(project);
  }

  async remove(actor: AdminActor, id: string) {
    await this.adminProjectRepo.delete(id);
    await this.auditService.log(actor, 'project.delete', 'project', id);
    return { message: 'Project deleted' };
  }
}
