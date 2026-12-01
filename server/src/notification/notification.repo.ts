import { Injectable } from '@nestjs/common';
import type { NotificationType, Prisma } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { userBasicSelect } from 'src/shared/repository/select';

const notificationInclude = {
  actor: { select: userBasicSelect },
  project: { select: { id: true, slug: true, name: true } },
  pin: { select: { id: true, text: true } },
} satisfies Prisma.NotificationInclude;

export type NotificationWithRefs = Prisma.NotificationGetPayload<{
  include: typeof notificationInclude;
}>;

@Injectable()
export class NotificationRepository {
  constructor(private readonly prismaService: PrismaService) {}

  async findRecipientUserIds(projectId: string): Promise<string[]> {
    const project = await this.prismaService.project.findUnique({
      where: { id: projectId },
      select: {
        ownerId: true,
        members: { select: { userId: true } },
        workspace: { select: { members: { select: { userId: true } } } },
      },
    });
    if (!project) return [];
    const userIds = new Set<string>();
    if (project.ownerId) userIds.add(project.ownerId);
    for (const member of project.members) userIds.add(member.userId);
    for (const member of project.workspace?.members ?? []) userIds.add(member.userId);
    return [...userIds];
  }

  async createForUsers(
    userIds: string[],
    data: {
      type: NotificationType;
      projectId: string;
      pinId: string;
      actorId: string | null;
      actorName: string | null;
    },
  ): Promise<NotificationWithRefs[]> {
    const created = await this.prismaService.notification.createManyAndReturn({
      data: userIds.map((userId) => ({ userId, ...data })),
      select: { id: true },
    });
    return this.prismaService.notification.findMany({
      where: { id: { in: created.map((notification) => notification.id) } },
      include: notificationInclude,
    });
  }

  async findPageByUser(
    userId: string,
    limit: number,
    cursor?: string,
  ): Promise<{ data: NotificationWithRefs[]; nextCursor: string | null }> {
    const notifications = await this.prismaService.notification.findMany({
      where: { userId },
      include: notificationInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const hasMore = notifications.length > limit;
    const data = hasMore ? notifications.slice(0, limit) : notifications;
    return { data, nextCursor: hasMore ? data[data.length - 1].id : null };
  }

  countUnread(userId: string): Promise<number> {
    return this.prismaService.notification.count({ where: { userId, readAt: null } });
  }

  async markRead(id: string, userId: string): Promise<boolean> {
    const result = await this.prismaService.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    return result.count > 0;
  }

  async markUnread(id: string, userId: string): Promise<void> {
    await this.prismaService.notification.updateMany({
      where: { id, userId },
      data: { readAt: null },
    });
  }

  async markAllRead(userId: string): Promise<void> {
    await this.prismaService.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  async exists(id: string, userId: string): Promise<boolean> {
    const notification = await this.prismaService.notification.findUnique({
      where: { id },
      select: { userId: true },
    });
    return notification?.userId === userId;
  }
}
