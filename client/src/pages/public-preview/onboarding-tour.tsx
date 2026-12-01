import { Button } from '@/components/ui/button'
import { ArrowRight, Check, Copy, Link2, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'

/**
 * Guided first-pin overlay (onboarding step 5). Renders only when the page was
 * opened with `?tour=1`. Two phases:
 *  - coach: a quiet hint card above the pin control (ModeBar) — no dim/overlay,
 *    the page stays fully interactive; a soft pulse ring nudges the pin button.
 *  - success: after the first pin posts, celebrate + offer the next steps.
 * Self-contained: captures the tour intent once, watches `pinCount`, and clears
 * the URL flag on the first pin (and on dismiss) so a refresh won't re-trigger.
 */
export function OnboardingTour({
  projectSlug,
  pinCount,
}: {
  projectSlug: string
  pinCount: number
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  // Capture intent once so clearing the URL flag doesn't unmount the success card.
  const [isTour] = useState(() => searchParams.get('tour') === '1')
  const [phase, setPhase] = useState<'coach' | 'success'>('coach')
  const [dismissed, setDismissed] = useState(false)
  const [copied, setCopied] = useState(false)
  const baseline = useRef(pinCount)

  const clearFlag = useCallback(() => {
    setSearchParams(
      (prev) => {
        prev.delete('tour')
        return prev
      },
      { replace: true },
    )
  }, [setSearchParams])

  // First pin posted → celebrate + clear the flag immediately.
  useEffect(() => {
    if (!isTour || phase !== 'coach') return
    if (pinCount > baseline.current) {
      setPhase('success')
      clearFlag()
    }
  }, [pinCount, isTour, phase, clearFlag])

  const dismiss = useCallback(() => {
    setDismissed(true)
    clearFlag()
  }, [clearFlag])

  const copyLink = useCallback(async () => {
    const url = `${window.location.origin}/p/${projectSlug}`
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      toast.success(t('onboarding.tour.invite.copied'))
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error(url)
    }
  }, [projectSlug, t])

  if (!isTour || dismissed) return null

  if (phase === 'coach') {
    return (
      <>
        {/* Soft pulse ring on the pin-mode button (mode-bar centre) — a few pulses,
            then quiet. No dim, no spotlight: the page stays fully interactive. */}
        <span
          aria-hidden
          className="animate-onboarding-pulse pointer-events-none fixed bottom-6 left-1/2 z-[61] size-8 -translate-x-1/2 rounded-lg"
          style={{ animationIterationCount: 3 }}
        />
        {/* Compact hint card, sitting just above the control, pointing down. */}
        <div className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 pointer-events-auto fixed bottom-20 left-1/2 z-[55] w-[min(19rem,calc(100vw-2rem))] -translate-x-1/2 motion-safe:duration-300">
          <div className="bg-popover text-popover-foreground ring-foreground/10 rounded-xl p-4 shadow-lg ring-1">
            <p className="text-sm font-semibold">
              {t('onboarding.tour.coachTitle')}
            </p>
            <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
              {t('onboarding.tour.coachBody')}
            </p>
            <button
              type="button"
              onClick={dismiss}
              className="text-muted-foreground hover:text-foreground mt-3 cursor-pointer text-xs font-medium">
              {t('onboarding.tour.skip')}
            </button>
          </div>
          <span className="bg-popover ring-foreground/10 absolute -bottom-1.5 left-1/2 size-3 -translate-x-1/2 rotate-45 rounded-[2px] ring-1" />
        </div>
      </>
    )
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-6">
      <div
        className="bg-background/70 absolute inset-0 backdrop-blur-sm"
        onClick={dismiss}
      />
      <div className="bg-card text-card-foreground ring-foreground/10 motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 relative z-10 flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl p-6 text-center shadow-xl ring-1 motion-safe:duration-300">
        <div className="text-success bg-success/10 motion-safe:animate-in motion-safe:zoom-in-50 flex size-16 items-center justify-center rounded-full motion-safe:duration-300">
          <svg
            viewBox="0 0 24 24"
            className="size-8"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round">
            <path className="animate-draw-check" d="M5 13l4 4L19 7" />
          </svg>
        </div>

        <div className="flex flex-col gap-1">
          <h2 className="font-heading text-lg font-semibold">
            {t('onboarding.tour.successTitle')}
          </h2>
          <p className="text-muted-foreground text-sm">
            {t('onboarding.tour.successBody')}
          </p>
        </div>

        <div className="mt-1 flex w-full flex-col gap-2">
          <NextCard
            icon={Link2}
            title={t('onboarding.tour.invite.title')}
            desc={t('onboarding.tour.invite.desc')}
            actionLabel={
              copied
                ? t('onboarding.tour.invite.copied')
                : t('onboarding.tour.invite.action')
            }
            affordance={
              copied ? (
                <Check className="text-success size-4" />
              ) : (
                <Copy className="size-4" />
              )
            }
            onClick={copyLink}
          />
          <NextCard
            icon={Sparkles}
            title={t('onboarding.tour.connect.title')}
            desc={t('onboarding.tour.connect.desc')}
            actionLabel={t('onboarding.tour.connect.action')}
            affordance={<ArrowRight className="size-4" />}
            onClick={() => navigate('/mcp')}
          />
        </div>

        <Button onClick={dismiss} className="mt-1 h-10 w-full">
          {t('onboarding.tour.done')}
        </Button>
      </div>
    </div>
  )
}

function NextCard({
  icon: Icon,
  title,
  desc,
  actionLabel,
  affordance,
  onClick,
}: {
  icon: React.ElementType
  title: string
  desc: string
  actionLabel: string
  affordance: React.ReactNode
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={actionLabel}
      className="border-border hover:bg-muted/60 flex w-full cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition-colors motion-safe:duration-200">
      <span className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
        <Icon className="size-4" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-medium">{title}</span>
        <span className="text-muted-foreground text-xs leading-snug">
          {desc}
        </span>
      </span>
      <span className="text-muted-foreground shrink-0">{affordance}</span>
    </button>
  )
}
