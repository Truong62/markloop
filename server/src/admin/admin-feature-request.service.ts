import { Injectable, NotFoundException } from '@nestjs/common';
import type { FeatureRequestStatus } from 'generated/prisma/client';
import { keyToPublicUrl } from 'src/storage/object-url';
import {
  AdminFeatureRequestRepo,
  type AdminFeatureRequestListParams,
  type AdminFeatureRequestRow,
} from './admin-feature-request.repo';
import { AuditService, type AdminActor } from './audit.service';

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

type CreateData = {
  title: string;
  description: string;
  status?: FeatureRequestStatus;
  isPublished?: boolean;
};

type UpdateData = {
  title?: string;
  description?: string;
  status?: FeatureRequestStatus;
  isPublished?: boolean;
};

@Injectable()
export class AdminFeatureRequestService {
  constructor(
    private readonly repo: AdminFeatureRequestRepo,
    private readonly auditService: AuditService,
  ) {}

  async list(params: AdminFeatureRequestListParams) {
    const { rows, total } = await this.repo.findMany(params);
    return {
      items: rows.map(toAdminFeatureRequest),
      total,
      page: params.page,
      pageSize: params.pageSize,
    };
  }

  async create(actor: AdminActor, data: CreateData) {
    const row = await this.repo.create({ userId: actor.id, ...data });
    await this.auditService.log(actor, 'featureRequest.create', 'featureRequest', row.id, data);
    return toAdminFeatureRequest(row);
  }

  async update(actor: AdminActor, id: string, data: UpdateData) {
    if (!(await this.repo.findById(id))) throw new NotFoundException('Feature request not found');
    const row = await this.repo.update(id, data);
    await this.auditService.log(actor, 'featureRequest.update', 'featureRequest', id, data);
    return toAdminFeatureRequest(row);
  }

  async remove(actor: AdminActor, id: string) {
    if (!(await this.repo.findById(id))) throw new NotFoundException('Feature request not found');
    await this.repo.delete(id);
    await this.auditService.log(actor, 'featureRequest.delete', 'featureRequest', id);
    return { message: 'Feature request deleted' };
  }
}
