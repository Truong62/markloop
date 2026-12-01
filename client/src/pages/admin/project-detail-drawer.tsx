import { Badge } from '@/components/ui/badge'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { apiErrorMessage } from '@/lib/utils'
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

export function ProjectDetailDrawer({
  projectId,
  onOpenChange,
}: {
  projectId: string | null
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()

  const detailQuery = useQuery({
    queryKey: ['admin', 'projects', projectId, 'detail'],
    queryFn: () => adminService.getProject(projectId!),
    enabled: !!projectId,
  })
  const detail = detailQuery.data

  useEffect(() => {
    if (detailQuery.isError) {
      toast.error(apiErrorMessage(detailQuery.error, t('admin.toast.loadFail')))
    }
  }, [detailQuery.isError, detailQuery.error, t])

  return (
    <Sheet open={!!projectId} onOpenChange={onOpenChange}>
      <SheetContent className="gap-0">
        <SheetHeader>
          <SheetTitle>{t('admin.projectDetail.title')}</SheetTitle>
          <SheetDescription>{t('admin.projectDetail.desc')}</SheetDescription>
        </SheetHeader>

        {!detail ? (
          <div className="flex flex-col gap-4 p-4">
            <Skeleton className="h-10 w-full" />
            <div className="grid grid-cols-2 gap-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-4">
            <div className="min-w-0">
              <p className="truncate font-medium">{detail.name}</p>
              <p className="text-muted-foreground truncate text-sm">
                {detail.slug}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Badge variant="outline">{detail.visibility}</Badge>
              <Badge variant={detail.enabled ? 'success' : 'secondary'}>
                {detail.enabled ? t('admin.enabled') : t('admin.disabled')}
              </Badge>
              <Badge variant="outline">{detail.sourceType}</Badge>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Stat label={t('admin.cols.pins')} value={detail.pinCount} />
              <Stat
                label={t('admin.cols.versions')}
                value={detail.versionCount}
              />
            </div>

            <dl className="flex flex-col gap-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground shrink-0">
                  {t('admin.cols.owner')}
                </dt>
                <dd className="truncate">{detail.owner?.email ?? '—'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground shrink-0">
                  {t('admin.tabs.workspaces')}
                </dt>
                <dd className="truncate">{detail.workspace?.name ?? '—'}</dd>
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
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
