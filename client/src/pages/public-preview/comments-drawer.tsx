import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SheetHeader, SheetTitle } from '@/components/ui/sheet'
import {
  canDoStatus,
  isResolved,
  matchFeedbackFilter,
  type FeedbackFilter,
} from '@/lib/pin-lifecycle'
import { apiErrorMessage, cn, splitImages } from '@/lib/utils'
import { pinService, type Pin, type PinStatus } from '@/services/pinService'
import type { EffectiveRole } from '@/services/projectService'
import {
  Check,
  CheckCheck,
  Eye,
  EyeOff,
  MessageSquare,
  Trash2,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { AiStatusChip } from './ai-status-chip'

const FILTERS: { key: FeedbackFilter; label: string }[] = [
  { key: 'all', label: 'common.all' },
  { key: 'unapplied', label: 'publicPreview.filter.unapplied' },
  { key: 'applied', label: 'publicPreview.applied' },
  { key: 'resolved', label: 'publicPreview.filter.resolved' },
]

export function CommentsDrawer({
  pins,
  currentUserId,
  myRole,
  dotsVisible,
  onToggleDots,
  onSelect,
  onClose,
  onPinUpdated,
  onPinDeleted,
}: {
  pins: Pin[]
  currentUserId?: string
  myRole?: EffectiveRole
  dotsVisible: boolean
  onToggleDots: () => void
  onSelect: (pin: Pin) => void
  onClose: () => void
  // Incremental patches from mutation responses (work even when the socket is down).
  onPinUpdated: (pin: Pin) => void
  onPinDeleted: (pinId: string) => void
}) {
  const { t } = useTranslation()
  const [filter, setFilter] = useState<FeedbackFilter>('all')

  const indexOf = new Map(pins.map((p, i) => [p.id, i + 1]))
  const shown = pins
    .filter((p) => matchFeedbackFilter(p.status, filter))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  const permsFor = (p: Pin) => ({
    isOwner: myRole === 'OWNER',
    canEditWork: myRole === 'OWNER' || myRole === 'EDITOR',
    isAuthor: !!currentUserId && p.authorId === currentUserId,
    isGuestPin: p.authorId == null,
  })

  const changeStatus = async (p: Pin, to: PinStatus) => {
    try {
      const updated = await pinService.updateStatus(p.id, to)
      onPinUpdated(updated)
    } catch (err) {
      toast.error(
        apiErrorMessage(err, t('projectDetail.drawer.toastStatusFail')),
      )
    }
  }

  const deletePin = async (p: Pin) => {
    try {
      await pinService.remove(p.id)
      onPinDeleted(p.id)
      toast.success(t('publicPreview.toastDeleted'))
    } catch (err) {
      toast.error(apiErrorMessage(err, t('publicPreview.toastDeleteFail')))
    }
  }

  return (
    <div className="flex h-full flex-col">
      <SheetHeader className="flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageSquare className="text-muted-foreground size-4" />
          <SheetTitle>Feedback · {pins.length}</SheetTitle>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={onToggleDots}
            title={
              dotsVisible
                ? t('publicPreview.hideDots')
                : t('publicPreview.showDots')
            }
            className="text-muted-foreground hover:text-foreground cursor-pointer p-1">
            {dotsVisible ? (
              <Eye className="size-4" />
            ) : (
              <EyeOff className="size-4" />
            )}
          </button>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground cursor-pointer p-1">
            <X className="size-4" />
          </button>
        </div>
      </SheetHeader>

      <div className="flex gap-1 px-5 pt-3 pb-2">
        {FILTERS.map((f) => {
          const count = pins.filter((p) =>
            matchFeedbackFilter(p.status, f.key),
          ).length
          return (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={
                'rounded-full px-2.5 py-1 text-xs font-medium transition-colors ' +
                (filter === f.key
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted')
              }>
              {t(f.label)} <span className="opacity-70">{count}</span>
            </button>
          )
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {shown.map((pin) => {
          const perms = permsFor(pin)
          const resolved = isResolved(pin.status)
          const showResolve =
            !resolved && !!currentUserId && canDoStatus('VERIFIED', perms)
          const canDelete = perms.isOwner || perms.isAuthor
          return (
            <div
              key={pin.id}
              className="group hover:bg-muted/50 flex w-full items-start gap-3 border-b px-5 py-4">
              <button
                onClick={() => onSelect(pin)}
                className="flex min-w-0 flex-1 items-start gap-3 text-left">
                <span className="bg-primary text-primary-foreground mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold">
                  {indexOf.get(pin.id)}
                </span>

                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <p className="text-muted-foreground text-[11px] leading-none">
                    {pin.author?.name ??
                      pin.authorName ??
                      t('projectDetail.guest')}
                  </p>
                  <p className="truncate text-sm leading-snug">{pin.text}</p>

                  {(() => {
                    const replies = pin.comments.filter(
                      (c) => c.kind !== 'update',
                    ).length
                    const imgs = splitImages(pin.imageUrl).length
                    const bits: string[] = []
                    if (replies)
                      bits.push(
                        t('publicPreview.replyCount', { count: replies }),
                      )
                    if (imgs)
                      bits.push(t('publicPreview.imageCount', { count: imgs }))
                    const tags = (pin.intentTags ?? []).slice(0, 3)
                    if (!bits.length && !tags.length) return null
                    return (
                      <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                        {bits.length > 0 && <span>{bits.join(' · ')}</span>}
                        {tags.map((tag) => (
                          <Badge
                            key={tag}
                            variant="secondary"
                            className="px-1.5 py-0.5">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    )
                  })()}

                  <AiStatusChip pin={pin} />
                </div>
              </button>
              <div className="mt-0.5 flex shrink-0 items-center gap-2">
                {resolved ? (
                  <CheckCheck
                    className="text-muted-foreground size-4"
                    aria-label={t('publicPreview.filter.resolved')}
                  />
                ) : (
                  <span
                    title={
                      pin.status === 'APPLIED'
                        ? t('publicPreview.applied')
                        : t('publicPreview.filter.unapplied')
                    }
                    className={cn(
                      'size-2.5 rounded-full',
                      pin.status === 'APPLIED'
                        ? 'bg-green-600'
                        : 'bg-amber-500',
                    )}
                  />
                )}

                <div className="flex items-center opacity-0 transition-opacity group-hover:opacity-100">
                  {showResolve && (
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      title={t('publicPreview.markDone')}
                      onClick={() => void changeStatus(pin, 'VERIFIED')}>
                      <Check className="size-3.5" />
                    </Button>
                  )}
                  {canDelete && (
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      title={t('common.delete')}
                      onClick={() => void deletePin(pin)}>
                      <Trash2 className="text-destructive size-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )
        })}
        {shown.length === 0 && (
          <div className="text-muted-foreground flex flex-col items-center gap-2 px-5 py-16 text-center text-sm">
            <MessageSquare className="size-7 opacity-40" />
            {pins.length === 0
              ? currentUserId
                ? t('publicPreview.emptyNoFeedback')
                : t('publicPreview.emptyNoFeedbackGuest')
              : t('publicPreview.emptyFilter')}
          </div>
        )}
      </div>

      <div className="text-muted-foreground border-t px-5 py-3 text-[11px]">
        {currentUserId ? (
          <Trans
            i18nKey="publicPreview.switchToEditHint"
            components={{
              b: <span className="text-foreground font-medium" />,
            }}
          />
        ) : (
          t('publicPreview.signInToPinHint')
        )}
      </div>
    </div>
  )
}
