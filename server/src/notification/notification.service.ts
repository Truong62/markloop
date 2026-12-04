import { Injectable, Logger } from '@nestjs/common';
import { ActivityService } from 'src/activity/activity.service';
import { RealtimeGateway } from 'src/realtime/realtime.gateway';
import { NotificationType } from 'src/shared/constants/notification.constants';
import { AGENT_AUTHOR_NAME } from 'src/shared/constants/pin.constants';
import { SharedUserRepository } from 'src/shared/repository/sharedUser.repo';
import { EmailService } from 'src/shared/service/email.service';
import { NotificationNotFoundException } from './notification.error';
import type { NotificationListQueryType, NotificationListResType } from './notification.model';
import { NotificationRepository, type NotificationWithRefs } from './notification.repo';

const UNKNOWN_ACTOR_NAME = 'Ai đó';
const MENTION_SNIPPET_MAX_LENGTH = 140;

type DisplayActor = { authorId: string | null; authorName: string | null };

interface NotificationEvent {
  type: NotificationType;
  projectId: string;
  pinId: string;
  displayActor: DisplayActor;
  actorUserId: string | null;
}

interface ProjectAudienceNotification extends NotificationEvent {
  excludedUserIds: string[];
  extraRecipientIds?: string[];
}

interface NotificationDelivery extends NotificationEvent {
  recipientUserIds: string[];
  shouldEmailOffline: boolean;
}

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    private readonly notificationRepository: NotificationRepository,
    private readonly realtime: RealtimeGateway,
    private readonly sharedUserRepository: SharedUserRepository,
    private readonly emailService: EmailService,
    private readonly activityService: ActivityService,
  ) {}

  async list(userId: string, query: NotificationListQueryType): Promise<NotificationListResType> {
    const [page, unreadCount] = await Promise.all([
      this.notificationRepository.findPageByUser(userId, query.limit, query.cursor),
      this.notificationRepository.countUnread(userId),
    ]);
    return { data: page.data, unreadCount, nextCursor: page.nextCursor };
  }

  async markRead(id: string, userId: string) {
    if (!(await this.notificationRepository.isOwnedByUser(id, userId))) throw NotificationNotFoundException;
    await this.notificationRepository.markRead(id, userId);
    return { message: 'Notification marked as read' };
  }

  async markUnread(id: string, userId: string) {
    if (!(await this.notificationRepository.isOwnedByUser(id, userId))) throw NotificationNotFoundException;
    await this.notificationRepository.markUnread(id, userId);
    return { message: 'Notification marked as unread' };
  }

  async markAllRead(userId: string) {
    await this.notificationRepository.markAllRead(userId);
    return { message: 'All notifications marked as read' };
  }

  dispatchPinCreated(
    pin: { id: string; projectId: string; authorId: string | null; authorName: string | null },
    actorUserId: string,
    excludeUserIds: string[] = [],
  ): Promise<void> {
    return this.notifyProjectAudience({
      type: NotificationType.PIN_CREATED,
      projectId: pin.projectId,
      pinId: pin.id,
      displayActor: pin,
      actorUserId,
      excludedUserIds: excludeUserIds,
    });
  }

  dispatchCommentCreated(
    pin: { id: string; projectId: string; authorId: string | null },
    comment: { authorId: string | null; authorName: string | null },
    actorUserId: string,
    excludeUserIds: string[] = [],
  ): Promise<void> {
    return this.notifyProjectAudience({
      type: NotificationType.COMMENT_CREATED,
      projectId: pin.projectId,
      pinId: pin.id,
      displayActor: comment,
      actorUserId,
      excludedUserIds: excludeUserIds,
      extraRecipientIds: pin.authorId ? [pin.authorId] : [],
    });
  }

  async dispatchMentioned(
    pin: { id: string; projectId: string },
    actor: DisplayActor,
    mentionedUserIds: string[],
    actorUserId: string,
  ): Promise<void> {
    if (mentionedUserIds.length === 0) return;
    await this.createAndEmit({
      type: NotificationType.MENTIONED,
      projectId: pin.projectId,
      pinId: pin.id,
      displayActor: actor,
      actorUserId,
      recipientUserIds: mentionedUserIds,
      shouldEmailOffline: true,
    });
  }

  async dispatchAiResult(
    pin: { id: string; projectId: string },
    recipientUserId: string | null,
    ok: boolean,
  ): Promise<void> {
    if (!recipientUserId) return;
    await this.createAndEmit({
      type: ok ? NotificationType.AI_DONE : NotificationType.AI_FAILED,
      projectId: pin.projectId,
      pinId: pin.id,
      displayActor: { authorId: null, authorName: AGENT_AUTHOR_NAME },
      actorUserId: null,
      recipientUserIds: [recipientUserId],
      shouldEmailOffline: false,
    });
  }

  private async notifyProjectAudience(notification: ProjectAudienceNotification): Promise<void> {
    const { excludedUserIds, extraRecipientIds = [], ...event } = notification;
    try {
      const recipientIds = await this.notificationRepository.findRecipientUserIds(event.projectId);
      const excluded = new Set(excludedUserIds);
      await this.createAndEmit({
        ...event,
        recipientUserIds: [...recipientIds, ...extraRecipientIds].filter((id) => !excluded.has(id)),
        shouldEmailOffline: false,
      });
    } catch (error) {
      this.logger.error(`Failed to resolve ${event.type} recipients for project ${event.projectId}`, error);
    }
  }

  private async createAndEmit(delivery: NotificationDelivery): Promise<void> {
    const { type, projectId, pinId, displayActor, actorUserId, recipientUserIds, shouldEmailOffline } =
      delivery;
    try {
      const targets = [...new Set(recipientUserIds)].filter((id) => id && id !== actorUserId);
      if (targets.length === 0) return;
      const notifications = await this.notificationRepository.createForUsers(targets, {
        type,
        projectId,
        pinId,
        actorId: displayActor.authorId,
        actorName: displayActor.authorName,
      });
      await this.realtime.emitNotificationCreated(notifications);
      if (shouldEmailOffline) await this.emailOfflineRecipients(notifications);
    } catch (error) {
      this.logger.error(`Failed to dispatch ${type} notification for project ${projectId}`, error);
    }
  }

  private async emailOfflineRecipients(notifications: NotificationWithRefs[]): Promise<void> {
    const recipients = await this.sharedUserRepository.findManyByIds([
      ...new Set(notifications.map((notification) => notification.userId)),
    ]);
    const emailByUserId = new Map(recipients.map((user) => [user.id, user.email]));
    for (const notification of notifications) {
      try {
        const email = emailByUserId.get(notification.userId);
        if (!email) continue;
        if (await this.activityService.isUserOnline(notification.userId)) continue;
        await this.emailService.sendMentionNotification({
          email,
          actorName: notification.actorName ?? notification.actor?.name ?? UNKNOWN_ACTOR_NAME,
          projectName: notification.project.name,
          projectSlug: notification.project.slug,
          snippet: (notification.pin?.text ?? '').slice(0, MENTION_SNIPPET_MAX_LENGTH),
        });
      } catch (error) {
        this.logger.error(`Failed to send mention email to ${notification.userId}`, error);
      }
    }
  }
}
