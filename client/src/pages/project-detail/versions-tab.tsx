import { VersionsIllustration } from '@/components/empty-illustrations'
import { EmptyState } from '@/components/empty-state'
import { LoadingState } from '@/components/loading-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { useUpgrade } from '@/contexts/upgrade-context'
import { queryKeys } from '@/lib/query-keys'
import { apiErrorMessage, cn, timeAgo } from '@/lib/utils'
import { versionService, type VersionStatus } from '@/services/versionService'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Code2, ExternalLink, GitBranch, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

const VERSION_STATUS_VARIANT: Record<
  VersionStatus,
  React.ComponentProps<typeof Badge>['variant']
> = {
  DRAFT: 'secondary',
  REVIEW: 'warning',
  APPROVED: 'success',
  DENIED: 'destructive',
}

export function VersionsTab({
  projectId,
  canEdit,
  isOwner,
  reloadTick,
  onEditSource,
}: {
  projectId: string
  canEdit: boolean
  isOwner: boolean
  reloadTick: number
  onEditSource: () => void
}) {
  const [busy, setBusy] = useState(false)
  const { t } = useTranslation()
  const { handleQuotaError } = useUpgrade()
  const queryClient = useQueryClient()

  const { data: versions = [], isLoading: loading } = useQuery({
    queryKey: [...queryKeys.versions(projectId), reloadTick],
    queryFn: () => versionService.list(projectId),
  })

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true)
    try {
      await fn()
      toast.success(ok)
      await queryClient.invalidateQueries({
        queryKey: queryKeys.versions(projectId),
      })
    } catch (err) {
      if (!handleQuotaError(err)) {
        toast.error(
          apiErrorMessage(err, t('projectDetail.versions.toastActionFail')),
        )
      }
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingState />

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-xs">
          {t('projectDetail.versions.intro')}
        </p>
        {canEdit && (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={onEditSource}>
              <Code2 />
              {t('projectDetail.versions.editSource')}
            </Button>
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                void act(
                  () => versionService.create(projectId),
                  t('projectDetail.versions.toastSnapshot'),
                )
              }>
              <GitBranch />
              {t('projectDetail.versions.snapshot')}
            </Button>
          </div>
        )}
      </div>

      {versions.length === 0 ? (
        <Card className="p-0">
          <EmptyState
            illustration={<VersionsIllustration />}
            title={t('projectDetail.versions.emptyTitle')}
            description={
              canEdit
                ? t('projectDetail.versions.emptyCanEdit')
                : t('projectDetail.versions.emptyNoEdit')
            }
            action={
              canEdit && (
                <Button size="sm" disabled={busy} onClick={onEditSource}>
                  <Code2 />
                  {t('projectDetail.versions.editSource')}
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <Card className="flex flex-col gap-1 p-2">
          {versions.map((v, i) => (
            <div key={v.id}>
              {i > 0 && <Separator />}
              <div className="flex items-start gap-3 px-2 py-3">
                <div className="flex flex-col items-center self-stretch pt-1">
                  <span
                    className={cn(
                      'size-2.5 shrink-0 rounded-full ring-2',
                      v.status === 'APPROVED'
                        ? 'bg-success ring-success/30'
                        : v.status === 'DENIED'
                          ? 'bg-destructive ring-destructive/30'
                          : 'bg-primary ring-primary/30',
                    )}
                  />
                  {i < versions.length - 1 && (
                    <span className="bg-border mt-1 w-px flex-1" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-medium">v{v.n}</span>
                    <Badge variant={VERSION_STATUS_VARIANT[v.status]}>
                      {t(`versionStatus.${v.status.toLowerCase()}`)}
                    </Badge>
                    {v.name && (
                      <span className="text-muted-foreground text-xs">
                        {v.name}
                      </span>
                    )}
                  </div>
                  <p className="text-muted-foreground mt-1 text-[11px]">
                    {v.author?.name ?? t('projectDetail.versions.system')} ·{' '}
                    {timeAgo(v.createdAt)}
                    {v.reviewedBy &&
                      ` · ${t('projectDetail.versions.reviewedBy', {
                        name: v.reviewedBy.name,
                      })}`}
                    {v.reviewNote && ` · “${v.reviewNote}”`}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {v.htmlUrl && (
                      <Button asChild size="sm" variant="outline">
                        <a href={v.htmlUrl} target="_blank" rel="noreferrer">
                          <ExternalLink />
                          {t('projectDetail.versions.viewHtml')}
                        </a>
                      </Button>
                    )}
                    {canEdit && v.status === 'DRAFT' && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() =>
                          void act(
                            () => versionService.submit(v.id),
                            t('projectDetail.versions.toastSubmit'),
                          )
                        }>
                        {t('projectDetail.versions.submitReview')}
                      </Button>
                    )}
                    {isOwner && v.status === 'REVIEW' && (
                      <>
                        <Button
                          size="sm"
                          className="bg-success/15 text-success hover:bg-success/25 border-transparent"
                          disabled={busy}
                          onClick={() =>
                            void act(
                              () => versionService.approve(v.id),
                              t('projectDetail.versions.toastApprove'),
                            )
                          }>
                          <Check />
                          {t('projectDetail.versions.approve')}
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={busy}
                          onClick={() =>
                            void act(
                              () => versionService.deny(v.id),
                              t('projectDetail.versions.toastDeny'),
                            )
                          }>
                          <X />
                          {t('projectDetail.versions.deny')}
                        </Button>
                      </>
                    )}
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                          void act(
                            () => versionService.rollback(v.id),
                            t('projectDetail.versions.toastRollback'),
                          )
                        }>
                        {t('projectDetail.versions.rollback')}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
