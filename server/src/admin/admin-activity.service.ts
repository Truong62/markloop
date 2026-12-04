import { Injectable } from '@nestjs/common';
import { AdminActivityRepo } from './admin-activity.repo';
import { toPage } from './admin-pagination';
import { AdminUserRepo } from './admin-user.repo';
import { UNKNOWN_NAME } from './admin.constants';
import type { AdminActivityListQueryDTO } from './admin.dto';

const USER_ACTIVITY_TIMELINE_LIMIT = 30;

@Injectable()
export class AdminActivityService {
  constructor(
    private readonly adminActivityRepo: AdminActivityRepo,
    private readonly adminUserRepo: AdminUserRepo,
  ) {}

  async list(params: AdminActivityListQueryDTO) {
    const { rows, total } = await this.adminActivityRepo.findMany(params);

    const userIds = [...new Set(rows.map((row) => row.userId))];
    const users = await this.adminUserRepo.findNamesAndEmailsByIds(userIds);
    const userById = new Map(users.map((user) => [user.id, user]));

    return toPage(
      rows.map((row) => ({
        id: row.id,
        userId: row.userId,
        userName: userById.get(row.userId)?.name ?? UNKNOWN_NAME,
        userEmail: userById.get(row.userId)?.email ?? null,
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        ip: row.ip,
        metadata: row.metadata,
        createdAt: row.createdAt,
      })),
      total,
      params,
    );
  }

  async listRecentForUser(userId: string) {
    const rows = await this.adminActivityRepo.findRecentByUser(userId, USER_ACTIVITY_TIMELINE_LIMIT);
    return rows.map((row) => ({
      id: row.id,
      action: row.action,
      targetType: row.targetType,
      targetId: row.targetId,
      createdAt: row.createdAt,
    }));
  }
}
