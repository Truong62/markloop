import { EmptyState } from '@/components/empty-state'
import { NotificationContent } from '@/components/notification-content'
import { PageHeader } from '@/components/page-header'
import { PageTitle } from '@/components/page-title'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useNotifications } from '@/contexts/notifications-context'
import { cn } from '@/lib/utils'
import type { AppNotification } from '@/services/notificationService'
import { Bell, CheckCheck, Mail, MailOpen, MoreHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

export default function Notifications() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const {
    notifications,
    unreadCount,
    hasMore,
    loadingMore,
    loadMore,
    markRead,
    markUnread,
    markAllRead,
  } = useNotifications()

  const open = (notification: AppNotification) => {
    markRead(notification)
    navigate(`/projects/${notification.project.slug}?tab=feedback`)
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6 md:p-10">
      <PageTitle title={t('nav.notifications')} />
      <PageHeader
        title={t('notifications.title')}
        subtitle={
          unreadCount > 0
            ? t('notifications.unreadCount', { count: unreadCount })
            : undefined
        }
        actions={
          unreadCount > 0 && (
            <Button variant="outline" size="sm" onClick={markAllRead}>
              <CheckCheck />
              {t('notifications.markAllRead')}
            </Button>
          )
        }
      />

      {notifications.length === 0 ? (
        <EmptyState icon={Bell} title={t('notifications.empty')} />
      ) : (
        <Card className="divide-y p-0">
          {notifications.map((notification) => (
            <div
              key={notification.id}
              className={cn(
                'group hover:bg-accent/40 flex cursor-pointer items-start gap-2.5 px-4 py-3 first:rounded-t-xl last:rounded-b-xl',
                !notification.readAt && 'bg-accent/60',
              )}
              onClick={() => open(notification)}>
              <NotificationContent notification={notification} />

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground size-7 shrink-0 opacity-0 group-hover:opacity-100 data-[state=open]:opacity-100"
                    aria-label={t('notifications.actions')}
                    onClick={(e) => e.stopPropagation()}>
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  onClick={(e) => e.stopPropagation()}>
                  {notification.readAt ? (
                    <DropdownMenuItem onSelect={() => markUnread(notification)}>
                      <Mail />
                      {t('notifications.markUnread')}
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem onSelect={() => markRead(notification)}>
                      <MailOpen />
                      {t('notifications.markRead')}
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ))}
        </Card>
      )}

      {hasMore && (
        <Button
          variant="outline"
          className="self-center"
          disabled={loadingMore}
          onClick={loadMore}>
          {loadingMore
            ? t('notifications.loading')
            : t('notifications.loadMore')}
        </Button>
      )}
    </div>
  )
}
