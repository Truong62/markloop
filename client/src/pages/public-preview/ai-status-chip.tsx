import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Pin } from '@/services/pinService'
import {
  Loader2,
  MessageCircleQuestion,
  PlugZap,
  RotateCcw,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

const AI_ACTIVE = new Set(['QUEUED', 'WORKING', 'FINISHING'])

// Counts elapsed time from `since` (ISO), updating every second → "2m 44s" / "1h 03m".
// Shows the reviewer how long the AI has been processing this feedback (rather than an absolute time).
function useElapsedLabel(since?: string | null): string | null {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!since) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [since])
  if (!since) return null
  const secs = Math.max(0, Math.round((now - Date.parse(since)) / 1000))
  const h = Math.floor(secs / 3600)
  const m = Math.floor((secs % 3600) / 60)
  const s = secs % 60
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`
  if (m) return `${m}m ${String(s).padStart(2, '0')}s`
  return `${s}s`
}

export function AiStatusChip({
  pin,
  showFailed = false,
  onConnect,
  onRecheck,
  className,
}: {
  pin: Pin
  showFailed?: boolean
  onConnect?: () => void
  onRecheck?: () => void | Promise<void>
  className?: string
}) {
  const { t } = useTranslation()
  const [rechecking, setRechecking] = useState(false)
  const active = !!pin.aiStatus && AI_ACTIVE.has(pin.aiStatus)
  const failed = showFailed && pin.aiStatus === 'FAILED'
  // NEEDS_INFO: the agent asked a question and paused. The pin drawer shows the full
  // question banner; here we only render a terse status label (also used in the list).
  const needsInfo = pin.aiStatus === 'NEEDS_INFO'
  // Hook is always called (before any early return).
  const elapsed = useElapsedLabel(active ? pin.aiStatusAt : null)
  if (!active && !failed && !needsInfo) return null

  if (needsInfo) {
    return (
      <div
        className={cn('flex min-w-0 items-center gap-1.5 text-xs', className)}>
        <MessageCircleQuestion className="size-3.5 shrink-0 text-amber-600" />
        <span className="text-foreground font-medium">
          {t('publicPreview.aiNeedsInfoChip')}
        </span>
      </div>
    )
  }

  // On-demand: QUEUED = tagged but nothing runs automatically → always prompt to run the agent (no passive "waiting").
  // When the agent actually picks it up it transitions to WORKING (server auto-marks) → this card disappears.
  if (pin.aiStatus === 'QUEUED') {
    const handleRecheck = async () => {
      if (!onRecheck) return
      setRechecking(true)
      try {
        await onRecheck()
      } finally {
        setRechecking(false)
      }
    }
    return (
      <div className={cn('flex min-w-0 flex-col gap-1.5 text-xs', className)}>
        <div className="flex items-center gap-1.5">
          <PlugZap className="size-3.5 shrink-0 text-amber-600" />
          <span className="text-foreground font-medium">
            {t('publicPreview.aiNoAgent')}
          </span>
        </div>
        {(onConnect || onRecheck) && (
          <>
            <p className="text-muted-foreground">
              {t('publicPreview.aiNoAgentHint')}
            </p>
            <div className="flex items-center gap-1.5">
              {onConnect && (
                <Button size="xs" variant="outline" onClick={onConnect}>
                  {t('publicPreview.aiConnectAgent')}
                </Button>
              )}
              {onRecheck && (
                <Button
                  size="xs"
                  variant="ghost"
                  disabled={rechecking}
                  onClick={() => void handleRecheck()}>
                  {rechecking ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <RotateCcw />
                  )}
                  {t('publicPreview.aiRecheck')}
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    )
  }

  const note = pin.aiStatusNote && (
    <span
      className="text-muted-foreground/70 truncate"
      title={pin.aiStatusNote}>
      {pin.aiStatusNote}
    </span>
  )

  if (active) {
    // QUEUED is handled in the branch above (early return) → only WORKING/FINISHING reach here.
    return (
      <div
        className={cn('flex min-w-0 items-center gap-1.5 text-xs', className)}>
        <span className="animate-shimmer-text shrink-0 font-medium">
          {t('publicPreview.aiWaiting')}
        </span>
        {note}
        {elapsed && (
          <span className="text-muted-foreground/60 shrink-0 tabular-nums">
            · {elapsed}
          </span>
        )}
      </div>
    )
  }

  return (
    <div
      className={cn(
        'text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs',
        className,
      )}>
      <span className="shrink-0 font-medium">
        {t('publicPreview.aiFailed')}
      </span>
      {note}
    </div>
  )
}
