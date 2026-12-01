import { FeedbackIllustration } from '@/components/empty-illustrations'
import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { UserAvatar } from '@/components/user-avatar'
import { matchFeedbackFilter, type FeedbackFilter } from '@/lib/pin-lifecycle'
import { timeAgo } from '@/lib/utils'
import type { Pin } from '@/services/pinService'
import { Copy, ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { PinStatusBadge } from './pin-status-badge'
import { displayName } from './utils'

const FILTERS: { key: FeedbackFilter; label: string }[] = [
  { key: 'all', label: 'common.all' },
  { key: 'unapplied', label: 'publicPreview.filter.unapplied' },
  { key: 'applied', label: 'publicPreview.applied' },
  { key: 'resolved', label: 'publicPreview.filter.resolved' },
]

export function FeedbackTab({
  pins,
  slug,
  filter,
  setFilter,
  onOpenPin,
}: {
  pins: Pin[]
  slug: string
  filter: FeedbackFilter
  setFilter: (f: FeedbackFilter) => void
  onOpenPin: (pin: Pin) => void
}) {
  const { t } = useTranslation()
  const items = pins.filter((p) => matchFeedbackFilter(p.status, filter))

  const copyShareLink = async () => {
    // Clipboard is unavailable in insecure contexts / can be denied — fail with feedback.
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/p/${slug}`)
      toast.success(t('projects.toast.copied'))
    } catch {
      toast.error(t('projects.toast.copyFail'))
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {FILTERS.map(({ key, label }) => (
          <Button
            key={key}
            size="sm"
            variant={filter === key ? 'default' : 'outline'}
            onClick={() => setFilter(key)}>
            {t(label)}
          </Button>
        ))}
        <Button asChild size="sm" variant="ghost" className="ml-auto">
          <Link to={`/p/${slug}`} target="_blank">
            <ExternalLink />
            {t('projectDetail.feedback.openPrototype')}
          </Link>
        </Button>
      </div>

      <Card className="p-0">
        <div className="divide-y">
          {items.map((pin) => (
            <button
              key={pin.id}
              onClick={() => onOpenPin(pin)}
              className="hover:bg-muted/50 flex w-full items-start gap-3 px-4 py-3 text-left">
              <UserAvatar
                name={displayName(pin, t('projectDetail.guest'))}
                className="mt-0.5 size-6"
              />
              <div className="min-w-0 flex-1">
                <p className="text-muted-foreground mb-0.5 text-[11px]">
                  {displayName(pin, t('projectDetail.guest'))} ·{' '}
                  {timeAgo(pin.createdAt)}
                </p>
                <p className="truncate text-sm">{pin.text}</p>
                {pin.anchor && (
                  <p className="text-muted-foreground truncate font-mono text-[11px]">
                    {pin.anchor.selector}
                  </p>
                )}
              </div>
              <PinStatusBadge status={pin.status} />
            </button>
          ))}
          {items.length === 0 &&
            (pins.length === 0 ? (
              <EmptyState
                illustration={<FeedbackIllustration />}
                title={t('projectDetail.feedback.emptyNoFeedback')}
                description={t('projectDetail.feedback.emptyNoFeedbackDesc')}
                action={
                  <>
                    <Button asChild size="sm">
                      <Link
                        to={`/p/${slug}`}
                        target="_blank"
                        rel="noopener noreferrer">
                        <ExternalLink />
                        {t('projectDetail.feedback.openPrototype')}
                      </Link>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void copyShareLink()}>
                      <Copy />
                      {t('projectDetail.feedback.copyShareLink')}
                    </Button>
                  </>
                }
              />
            ) : (
              <EmptyState
                illustration={<FeedbackIllustration />}
                title={t('projectDetail.feedback.emptyNoStatus')}
                description={t('projectDetail.feedback.emptyNoStatusDesc')}
              />
            ))}
        </div>
      </Card>
    </div>
  )
}
