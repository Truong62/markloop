import { UserAvatar } from '@/components/user-avatar'
import { timeAgo } from '@/lib/utils'
import type { AppNotification } from '@/services/notificationService'
import { useTranslation } from 'react-i18next'

// eslint-disable-next-line react-refresh/only-export-components
export function notificationActorName(
  notification: AppNotification,
  t: (key: string) => string,
): string {
  return (
    notification.actor?.name ??
    notification.actorName ??
    t('notifications.someone')
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function notificationMessage(
  notification: AppNotification,
  t: (key: string, opts?: Record<string, unknown>) => string,
): string {
  const name = notificationActorName(notification, t)
  const key = {
    PIN_CREATED: 'notifications.pinCreated',
    COMMENT_CREATED: 'notifications.commentCreated',
    MENTIONED: 'notifications.mentioned',
    AI_DONE: 'notifications.aiDone',
    AI_FAILED: 'notifications.aiFailed',
  }[notification.type]
  return t(key, { name, project: notification.project.name })
}

export function NotificationContent({
  notification,
}: {
  notification: AppNotification
}) {
  const { t } = useTranslation()
  return (
    <>
      <UserAvatar
        name={notificationActorName(notification, t)}
        src={notification.actor?.avatar}
        className="mt-0.5 size-8 shrink-0"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug">
          {notificationMessage(notification, t)}
        </p>
        {notification.pin?.text && (
          <p className="text-muted-foreground mt-0.5 truncate text-xs">
            “{notification.pin.text}”
          </p>
        )}
        <p className="text-muted-foreground mt-0.5 text-[11px]">
          {timeAgo(notification.createdAt)}
        </p>
      </div>
      {!notification.readAt && (
        <span className="bg-primary mt-1.5 size-2 shrink-0 rounded-full" />
      )}
    </>
  )
}
