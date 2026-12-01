import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { apiErrorMessage, userInitials } from '@/lib/utils'
import { adminService } from '@/services/adminService'
import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="bg-muted/40 flex flex-col gap-0.5 rounded-lg border p-3">
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className="text-lg font-semibold tabular-nums">{value}</span>
    </div>
  )
}

export function UserDetailDrawer({
  userId,
  onOpenChange,
}: {
  userId: string | null
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()

  const detailQuery = useQuery({
    queryKey: ['admin', 'users', userId, 'detail'],
    queryFn: () => adminService.getUser(userId!),
    enabled: !!userId,
  })
  const activityQuery = useQuery({
    queryKey: ['admin', 'users', userId, 'activity'],
    queryFn: () => adminService.userActivity(userId!),
    enabled: !!userId,
  })
  const detail = detailQuery.data
  // Activity is a soft signal: fall back to an empty list if it fails to load.
  const activity = activityQuery.isError ? [] : activityQuery.data

  useEffect(() => {
    if (detailQuery.isError) {
      toast.error(apiErrorMessage(detailQuery.error, t('admin.toast.loadFail')))
    }
  }, [detailQuery.isError, detailQuery.error, t])

  return (
    <Sheet open={!!userId} onOpenChange={onOpenChange}>
      <SheetContent className="gap-0">
        <SheetHeader>
          <SheetTitle>{t('admin.userDetail.title')}</SheetTitle>
          <SheetDescription>{t('admin.userDetail.desc')}</SheetDescription>
        </SheetHeader>

        {!detail ? (
          <div className="flex flex-col gap-4 p-4">
            <Skeleton className="h-14 w-full" />
            <div className="grid grid-cols-3 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-4">
            <div className="flex items-center gap-3">
              <Avatar className="size-12">
                {detail.avatar && <AvatarImage src={detail.avatar} alt="" />}
                <AvatarFallback>
                  {userInitials(detail.name, detail.email)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate font-medium">{detail.name || '—'}</p>
                <p className="text-muted-foreground truncate text-sm">
                  {detail.email}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Badge variant="outline">{detail.roleName}</Badge>
              <Badge variant="secondary">{detail.status}</Badge>
              {detail.subscriptionTier && (
                <Badge variant="outline">
                  {detail.subscriptionTier}
                  {detail.subscriptionStatus
                    ? ` · ${detail.subscriptionStatus}`
                    : ''}
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <Stat
                label={t('admin.cols.projects')}
                value={detail.projectCount}
              />
              <Stat
                label={t('admin.tabs.workspaces')}
                value={detail.workspaceCount}
              />
              <Stat
                label={t('admin.userDetail.pins')}
                value={detail.pinCount}
              />
              <Stat
                label={t('admin.userDetail.comments')}
                value={detail.commentCount}
              />
              <Stat
                label={t('admin.userDetail.apiKeys')}
                value={detail.apiKeyCount}
              />
            </div>

            <dl className="flex flex-col gap-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">
                  {t('admin.userDetail.lastSeen')}
                </dt>
                <dd className="tabular-nums">
                  {detail.lastSeen
                    ? new Date(detail.lastSeen).toLocaleString()
                    : '—'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">
                  {t('admin.userDetail.joined')}
                </dt>
                <dd className="tabular-nums">
                  {new Date(detail.createdAt).toLocaleDateString()}
                </dd>
              </div>
            </dl>

            <div className="flex flex-col gap-2">
              <h4 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                {t('admin.userDetail.activity')}
              </h4>
              {activity === undefined ? (
                <Skeleton className="h-20 w-full" />
              ) : activity.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {t('admin.userDetail.noActivity')}
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {activity.map((a) => (
                    <li
                      key={a.id}
                      className="flex items-center justify-between gap-3 text-sm">
                      <Badge
                        variant="outline"
                        className="font-mono text-[11px]">
                        {a.action}
                      </Badge>
                      <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                        {new Date(a.createdAt).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
