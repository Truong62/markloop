import { Injectable, Logger } from '@nestjs/common';
import { RealtimeGateway } from 'src/realtime/realtime.gateway';
import { NotificationType } from 'src/shared/constants/notification.constants';
import { SharedUserRepository } from 'src/shared/repository/sharedUser.repo';
import { EmailService } from 'src/shared/service/email.service';
import { NotificationNotFoundException } from './notification.error';
import type { NotificationListQueryType, NotificationListResType } from './notification.model';
import { NotificationRepository, type NotificationWithRefs } from './notification.repo';

type DisplayActor = { authorId: string | null; authorName: string | null };

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    private readonly notificationRepository: NotificationRepository,
    private readonly realtime: RealtimeGateway,
    private readonly sharedUserRepository: SharedUserRepository,
    private readonly emailService: EmailService,
  ) {}

  async list(userId: string, query: NotificationListQueryType): Promise<NotificationListResType> {
    const [page, unreadCount] = await Promise.all([
      this.notificationRepository.findPageByUser(userId, query.limit, query.cursor),
      this.notificationRepository.countUnread(userId),
    ]);
    return { data: page.data, unreadCount, nextCursor: page.nextCursor };
  }

  async markRead(id: string, userId: string) {
    if (!(await this.notificationRepository.exists(id, userId))) throw NotificationNotFoundException;
    await this.notificationRepository.markRead(id, userId);
    return { message: 'Notification marked as read' };
  }

  async markUnread(id: string, userId: string) {
    if (!(await this.notificationRepository.exists(id, userId))) throw NotificationNotFoundException;
    await this.notificationRepository.markUnread(id, userId);
    return { message: 'Notification marked as unread' };
  }

  async markAllRead(userId: string) {
    await this.notificationRepository.markAllRead(userId);
    return { message: 'All notifications marked as read' };
  }

  // excludeUserIds: skip users who already got MENTIONED (avoid duplicate "new feedback" + "mentioned").
  dispatchPinCreated(
    pin: { id: string; projectId: string; authorId: string | null; authorName: string | null },
    actorUserId: string,
    excludeUserIds: string[] = [],
  ): void {
    void this.dispatch(NotificationType.PIN_CREATED, pin.projectId, pin.id, pin, actorUserId, excludeUserIds);
  }

  dispatchCommentCreated(
    pin: { id: string; projectId: string; authorId: string | null },
    comment: { authorId: string | null; authorName: string | null },
    actorUserId: string,
    excludeUserIds: string[] = [],
  ): void {
    // The pin author may not be a project member (public projects) — union them in so they still hear
    // about replies on their own pin. deliver() dedupes and drops the actor themself.
    void this.dispatch(
      NotificationType.COMMENT_CREATED,
      pin.projectId,
      pin.id,
      comment,
      actorUserId,
      excludeUserIds,
      pin.authorId ? [pin.authorId] : [],
    );
  }

  // @mention: notify only the mentioned users + email them when offline (high-signal).
  dispatchMentioned(
    pin: { id: string; projectId: string },
    actor: DisplayActor,
    mentionedUserIds: string[],
    actorUserId: string,
  ): void {
    if (mentionedUserIds.length === 0) return;
    void this.deliver(
      NotificationType.MENTIONED,
      pin.projectId,
      pin.id,
      actor,
      actorUserId,
      mentionedUserIds,
      true,
    );
  }

  // Notify whoever tagged the agent when the AI apply succeeds/fails. Actor = agent (no user).
  dispatchAiResult(
    pin: { id: string; projectId: string },
    recipientUserId: string | null,
    ok: boolean,
  ): void {
    if (!recipientUserId) return;
    void this.deliver(
      ok ? NotificationType.AI_DONE : NotificationType.AI_FAILED,
      pin.projectId,
      pin.id,
      { authorId: null, authorName: 'Markloop Agent' },
      '',
      [recipientUserId],
      false,
    );
  }

  private async dispatch(
    type: NotificationType,
    projectId: string,
    pinId: string,
    displayActor: DisplayActor,
    actorUserId: string,
    excludeUserIds: string[] = [],
    extraRecipientIds: string[] = [],
  ): Promise<void> {
    const recipientIds = await this.notificationRepository.findRecipientUserIds(projectId);
    const exclude = new Set(excludeUserIds);
    await this.deliver(
      type,
      projectId,
      pinId,
      displayActor,
      actorUserId,
      [...recipientIds, ...extraRecipientIds].filter((id) => !exclude.has(id)),
      false,
    );
  }

  private async deliver(
    type: NotificationType,
    projectId: string,
    pinId: string,
    displayActor: DisplayActor,
    actorUserId: string,
    userIds: string[],
    withEmail: boolean,
  ): Promise<void> {
    try {
      const targets = [...new Set(userIds)].filter((id) => id && id !== actorUserId);
      if (targets.length === 0) return;
      const notifications = await this.notificationRepository.createForUsers(targets, {
        type,
        projectId,
        pinId,
        actorId: displayActor.authorId,
        actorName: displayActor.authorName,
      });
      this.realtime.emitNotificationCreated(notifications);
      if (withEmail) await this.emailOfflineRecipients(notifications);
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
        if (await this.realtime.isUserOnline(notification.userId)) continue;
        await this.emailService.sendMentionNotification({
          email,
          actorName: notification.actorName ?? notification.actor?.name ?? 'Ai đó',
          projectName: notification.project?.name ?? 'project',
          projectSlug: notification.project?.slug ?? '',
          snippet: (notification.pin?.text ?? '').slice(0, 140),
        });
      } catch (error) {
        this.logger.error(`Failed to send mention email to ${notification.userId}`, error);
      }
    }
  }
}
