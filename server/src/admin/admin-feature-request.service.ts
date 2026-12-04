import { Injectable, NotFoundException } from '@nestjs/common';
import { keyToPublicUrl } from 'src/storage/object-url';
import type { AdminActor } from './admin-actor.decorator';
import { AdminFeatureRequestRepo, type AdminFeatureRequestRow } from './admin-feature-request.repo';
import { toPage } from './admin-pagination';
import type {
  AdminCreateFeatureRequestDTO,
  AdminFeatureRequestListQueryDTO,
  AdminUpdateFeatureRequestDTO,
} from './admin.dto';
import { AuditService } from './audit.service';

const toAdminFeatureRequest = (row: AdminFeatureRequestRow) => ({
  id: row.id,
  title: row.title,
  description: row.description,
  status: row.status,
  isPublished: row.isPublished,
  images: row.images.map((key) => keyToPublicUrl(key)).filter((url): url is string => !!url),
  voteCount: row._count.votes,
  commentCount: row._count.comments,
  author: {
    id: row.user.id,
    name: row.user.name,
    avatar: keyToPublicUrl(row.user.avatar),
  },
  createdAt: row.createdAt,
});

@Injectable()
export class AdminFeatureRequestService {
  constructor(
    private readonly adminFeatureRequestRepo: AdminFeatureRequestRepo,
    private readonly auditService: AuditService,
  ) {}

  async list(params: AdminFeatureRequestListQueryDTO) {
    const { rows, total } = await this.adminFeatureRequestRepo.findMany(params);
    return toPage(rows.map(toAdminFeatureRequest), total, params);
  }

  async create(actor: AdminActor, data: AdminCreateFeatureRequestDTO) {
    const row = await this.adminFeatureRequestRepo.create({ userId: actor.id, ...data });
    await this.auditService.log(actor, 'featureRequest.create', 'featureRequest', row.id, { ...data });
    return toAdminFeatureRequest(row);
  }

  async update(actor: AdminActor, id: string, data: AdminUpdateFeatureRequestDTO) {
    if (!(await this.adminFeatureRequestRepo.findById(id))) {
      throw new NotFoundException('Feature request not found');
    }
    const row = await this.adminFeatureRequestRepo.update(id, data);
    await this.auditService.log(actor, 'featureRequest.update', 'featureRequest', id, { ...data });
    return toAdminFeatureRequest(row);
  }

  async remove(actor: AdminActor, id: string) {
    if (!(await this.adminFeatureRequestRepo.findById(id))) {
      throw new NotFoundException('Feature request not found');
    }
    await this.adminFeatureRequestRepo.delete(id);
    await this.auditService.log(actor, 'featureRequest.delete', 'featureRequest', id);
    return { message: 'Feature request deleted' };
  }
}
