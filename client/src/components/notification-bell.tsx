import { NotificationContent } from '@/components/notification-content'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useNotifications } from '@/contexts/notifications-context'
import { cn } from '@/lib/utils'
import type { AppNotification } from '@/services/notificationService'
import { Bell, CheckCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'

export function NotificationBell() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { notifications, unreadCount, markRead, markAllRead } =
    useNotifications()

  const open = (notification: AppNotification) => {
    markRead(notification)
    navigate(`/projects/${notification.project.slug}?tab=feedback`)
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative size-8"
          aria-label={t('notifications.title')}>
          <Bell />
          {unreadCount > 0 && (
            <span className="bg-destructive absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold text-white">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-80 p-0 sm:w-96">
        <div className="flex items-center justify-between px-3 py-2">
          <span className="text-sm font-semibold">
            {t('notifications.title')}
          </span>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground h-7 gap-1 px-2 text-xs"
              onClick={markAllRead}>
              <CheckCheck className="size-3.5" />
              {t('notifications.markAllRead')}
            </Button>
          )}
        </div>
        <DropdownMenuSeparator className="my-0" />

        {notifications.length === 0 ? (
          <p className="text-muted-foreground px-3 py-8 text-center text-sm">
            {t('notifications.empty')}
          </p>
        ) : (
          <div className="max-h-[min(60vh,420px)] overflow-y-auto py-1">
            {notifications.map((notification) => (
              <DropdownMenuItem
                key={notification.id}
                onSelect={() => open(notification)}
                className={cn(
                  'mx-1 flex cursor-pointer items-start gap-2.5 px-2 py-2.5',
                  !notification.readAt && 'bg-accent/60',
                )}>
                <NotificationContent notification={notification} />
              </DropdownMenuItem>
            ))}
          </div>
        )}

        <DropdownMenuSeparator className="my-0" />
        <DropdownMenuItem asChild className="m-1 justify-center">
          <Link to="/notifications" className="cursor-pointer text-sm">
            {t('notifications.viewAll')}
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
