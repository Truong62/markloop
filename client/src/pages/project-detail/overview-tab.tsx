import {
  ChecklistIllustration,
  FeedbackIllustration,
} from '@/components/empty-illustrations'
import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { UserAvatar } from '@/components/user-avatar'
import { isUnapplied, type FeedbackFilter } from '@/lib/pin-lifecycle'
import { timeAgo } from '@/lib/utils'
import type { Pin, PinStatus } from '@/services/pinService'
import type { Project } from '@/services/projectService'
import { CircleDot, ExternalLink, MessageSquare, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { PinStatusBadge } from './pin-status-badge'
import { displayName } from './utils'

const ORDER: Record<PinStatus, number> = {
  REOPENED: 0,
  OPEN: 1,
  IN_PROGRESS: 2,
  APPLIED: 3,
  VERIFIED: 4,
}

export function OverviewTab({
  pins,
  project,
  onOpenPin,
  onGoto,
  onGotoMembers,
}: {
  pins: Pin[]
  project: Project
  onOpenPin: (pin: Pin) => void
  onGoto: (filter: FeedbackFilter) => void
  onGotoMembers: () => void
}) {
  const { t } = useTranslation()
  const todo = [...pins]
    .filter((p) => p.status !== 'VERIFIED')
    .sort((a, b) => ORDER[a.status] - ORDER[b.status])

  const stats = [
    {
      key: 'open',
      icon: CircleDot,
      label: t('projectDetail.overview.openFeedback'),
      value: pins.filter((p) => isUnapplied(p.status)).length,
      onClick: () => onGoto('unapplied'),
    },
    {
      key: 'total',
      icon: MessageSquare,
      label: t('projectDetail.overview.totalFeedback'),
      value: pins.length,
      onClick: () => onGoto('all'),
    },
    {
      key: 'members',
      icon: Users,
      label: t('projectDetail.overview.members'),
      value: project.members.length + (project.owner ? 1 : 0),
      onClick: onGotoMembers,
    },
  ]

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((s) => (
          <button
            key={s.key}
            onClick={s.onClick}
            className="hover:ring-primary/30 flex items-center gap-3 rounded-xl border p-4 text-left transition-all hover:shadow-sm">
            <span className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
              <s.icon className="size-4" />
            </span>
            <div className="leading-tight">
              <p className="text-xl font-semibold tabular-nums">{s.value}</p>
              <p className="text-muted-foreground text-xs">{s.label}</p>
            </div>
          </button>
        ))}
      </div>

      <Card className="p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-medium">
            {t('projectDetail.overview.needsAttention')}
          </p>
          <span className="text-muted-foreground text-xs">{todo.length}</span>
        </div>
        <div className="divide-y">
          {todo.map((pin) => {
            const author = displayName(pin, t('projectDetail.guest'))
            return (
              <button
                key={pin.id}
                onClick={() => onOpenPin(pin)}
                className="hover:bg-muted/50 flex w-full items-start gap-3 px-4 py-3 text-left">
                <UserAvatar name={author} className="mt-0.5 size-6" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{pin.text}</p>
                  <span className="text-muted-foreground text-[11px]">
                    {author} · {timeAgo(pin.createdAt)}
                  </span>
                </div>
                <PinStatusBadge status={pin.status} />
              </button>
            )
          })}
          {todo.length === 0 &&
            (pins.length === 0 ? (
              <EmptyState
                className="py-10"
                illustration={<FeedbackIllustration className="w-28" />}
                title={t('projectDetail.overview.emptyNoFeedback')}
                description={t('projectDetail.overview.emptyNoFeedbackDesc')}
                action={
                  <Button asChild size="sm">
                    <Link
                      to={`/p/${project.slug}`}
                      target="_blank"
                      rel="noopener noreferrer">
                      <ExternalLink />
                      {t('projectDetail.feedback.openPrototype')}
                    </Link>
                  </Button>
                }
              />
            ) : (
              <EmptyState
                className="py-10"
                illustration={<ChecklistIllustration className="w-28" />}
                title={t('projectDetail.overview.emptyAllVerified')}
                description={t('projectDetail.overview.emptyAllVerifiedDesc')}
              />
            ))}
        </div>
      </Card>
    </div>
  )
}
