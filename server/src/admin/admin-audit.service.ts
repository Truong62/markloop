import { Injectable } from '@nestjs/common';
import { AdminAuditRepo } from './admin-audit.repo';
import { toPage } from './admin-pagination';
import { AdminUserRepo } from './admin-user.repo';
import { UNKNOWN_NAME } from './admin.constants';
import type { AdminAuditListQueryDTO } from './admin.dto';

@Injectable()
export class AdminAuditService {
  constructor(
    private readonly adminAuditRepo: AdminAuditRepo,
    private readonly adminUserRepo: AdminUserRepo,
  ) {}

  async list(params: AdminAuditListQueryDTO) {
    const { rows, total } = await this.adminAuditRepo.findMany(params);

    const actorIds = [...new Set(rows.map((row) => row.actorId))];
    const actors = await this.adminUserRepo.findNamesByIds(actorIds);
    const nameById = new Map(actors.map((actor) => [actor.id, actor.name]));

    return toPage(
      rows.map((row) => ({
        id: row.id,
        actorId: row.actorId,
        actorName: nameById.get(row.actorId) ?? UNKNOWN_NAME,
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        metadata: row.metadata,
        createdAt: row.createdAt,
      })),
      total,
      params,
    );
  }
}
