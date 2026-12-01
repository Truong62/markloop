import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { isBundleFile, splitBundle } from '@/lib/bundle-html'
import { markOnboardingDone } from '@/lib/onboarding'
import { cn, slugify } from '@/lib/utils'
import {
  authService,
  type OnboardingGoal,
  type OnboardingRole,
  type OnboardingTeamSize,
  type PrototypeTool,
} from '@/services/authService'
import { quotaErrorFrom, type QuotaError } from '@/services/billingService'
import {
  projectService,
  type CreateProjectPayload,
  type SourceValidation,
} from '@/services/projectService'
import {
  ArrowRight,
  Check,
  Code2,
  Compass,
  Eye,
  Loader2,
  MoreHorizontal,
  Package,
  Palette,
  Rocket,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { SAMPLE_PAGE_HTML } from './sample-page'

const TOTAL_STEPS = 5

const ROLES: { value: OnboardingRole; icon: React.ElementType }[] = [
  { value: 'product', icon: Package },
  { value: 'design', icon: Palette },
  { value: 'engineering', icon: Code2 },
  { value: 'founder', icon: Rocket },
  { value: 'other', icon: MoreHorizontal },
]

const TEAM_SIZES: OnboardingTeamSize[] = ['solo', '2-5', '6-20', '21plus']

const GOALS: { value: OnboardingGoal; icon: React.ElementType }[] = [
  { value: 'team-feedback', icon: Users },
  { value: 'ai-autofix', icon: Sparkles },
  { value: 'client-review', icon: Eye },
  { value: 'exploring', icon: Compass },
]

// Staggered entrance shared by the step cards/headings.
const RISE =
  'motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:fill-mode-both'
const stagger = (i: number): React.CSSProperties => ({
  animationDelay: `${i * 70}ms`,
})

// Prepend https:// when missing, then validate. Returns a normalized URL or null.
function normalizeUrl(raw: string): string | null {
  const v = raw.trim()
  if (!v) return null
  const withProto = /^https?:\/\//i.test(v) ? v : `https://${v}`
  try {
    const u = new URL(withProto)
    if (!u.hostname.includes('.')) return null
    return u.toString()
  } catch {
    return null
  }
}

// The server caps project name at 150 and slug at 100 chars — clamp on our side so a
// long page <title> can never make the create 400 forever.
const MAX_PROJECT_NAME = 150
// Slug root ≤80 keeps root + '-xxxx' suffix comfortably under the 100-char cap.
const MAX_SLUG_ROOT = 80

// Short random suffix so a first project never collides on slug.
function uniqueSlug(base: string): string {
  const root = (slugify(base) || 'page')
    .slice(0, MAX_SLUG_ROOT)
    .replace(/-+$/, '')
  return `${root}-${Math.random().toString(36).slice(2, 6)}`
}

// Cap the preflight so a slow/hanging check never blocks onboarding (fail-forward).
// Clears the timer once the promise settles so no stray timeout lingers.
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms)
    p.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}

// Step-4 placeholder cycles through prototype-tool domains (visual only; a real
// placeholder + label keep the field accessible).
const PROTOTYPE_DOMAINS = [
  'prototype.vercel.app',
  'make.figma.com/…',
  'v0.app/…',
  'lovable.dev/…',
  'yoursite.framer.website',
]

function usePrefersReducedMotion() {
  const [reduce, setReduce] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduce(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduce
}

// Tool marks come in two forms: a MONOCHROME `node` (currentColor, the default)
// and a real-brand `brand` used only when the tool is selected/recommended.
type ToolKey = Exclude<PrototypeTool, 'other'>
const TOOL_MARKS: {
  key: ToolKey
  name: string
  node: React.ReactNode
  brand: React.ReactNode
}[] = [
  {
    key: 'figma-make',
    name: 'Figma Make',
    node: (
      <svg viewBox="0 0 24 24" className="size-full" fill="currentColor">
        <path d="M8.6 2h3.4v6.6H8.6a3.3 3.3 0 110-6.6z" />
        <path d="M12 2h3.4a3.3 3.3 0 110 6.6H12V2z" />
        <path d="M8.6 8.6H12v6.6H8.6a3.3 3.3 0 110-6.6z" />
        <circle cx="15.3" cy="11.9" r="3.3" />
        <path d="M12 15.2v3.3a3.3 3.3 0 11-3.4-3.3H12z" />
      </svg>
    ),
    brand: (
      <svg viewBox="0 0 24 24" className="size-full">
        <path d="M8.6 2h3.4v6.6H8.6a3.3 3.3 0 110-6.6z" fill="#f24e1e" />
        <path d="M12 2h3.4a3.3 3.3 0 110 6.6H12V2z" fill="#ff7262" />
        <path d="M8.6 8.6H12v6.6H8.6a3.3 3.3 0 110-6.6z" fill="#a259ff" />
        <circle cx="15.3" cy="11.9" r="3.3" fill="#1abcfe" />
        <path d="M12 15.2v3.3a3.3 3.3 0 11-3.4-3.3H12z" fill="#0acf83" />
      </svg>
    ),
  },
  {
    key: 'v0',
    name: 'v0',
    node: (
      <svg viewBox="0 0 24 24" className="size-full">
        <text
          x="12"
          y="16.5"
          textAnchor="middle"
          fontSize="12.5"
          fontWeight="700"
          fill="currentColor">
          v0
        </text>
      </svg>
    ),
    brand: (
      <svg viewBox="0 0 24 24" className="size-full">
        <text
          x="12"
          y="16.5"
          textAnchor="middle"
          fontSize="12.5"
          fontWeight="700"
          fill="#ffffff">
          v0
        </text>
      </svg>
    ),
  },
  {
    key: 'lovable',
    name: 'Lovable',
    node: (
      <svg viewBox="0 0 24 24" className="size-full" fill="currentColor">
        <path d="M12 20.5S3.5 15.6 3.5 9.6C3.5 6.7 5.6 5 8 5c1.7 0 3.1 1 4 2.3C12.9 6 14.3 5 16 5c2.4 0 4.5 1.7 4.5 4.6 0 6-8.5 10.9-8.5 10.9z" />
      </svg>
    ),
    brand: (
      <svg viewBox="0 0 24 24" className="size-full">
        <path
          d="M12 20.5S3.5 15.6 3.5 9.6C3.5 6.7 5.6 5 8 5c1.7 0 3.1 1 4 2.3C12.9 6 14.3 5 16 5c2.4 0 4.5 1.7 4.5 4.6 0 6-8.5 10.9-8.5 10.9z"
          fill="#ff4d6d"
        />
      </svg>
    ),
  },
  {
    key: 'framer',
    name: 'Framer',
    node: (
      <svg viewBox="0 0 24 24" className="size-full" fill="currentColor">
        <path d="M6 2h12v6.7h-6.7L6 2zm0 6.7h6.7L18 15.3h-6.7V22L6 15.3V8.7z" />
      </svg>
    ),
    brand: (
      <svg viewBox="0 0 24 24" className="size-full">
        <path
          d="M6 2h12v6.7h-6.7L6 2zm0 6.7h6.7L18 15.3h-6.7V22L6 15.3V8.7z"
          fill="#0099ff"
        />
      </svg>
    ),
  },
  {
    key: 'vercel',
    name: 'Vercel',
    node: (
      <svg viewBox="0 0 24 24" className="size-full" fill="currentColor">
        <path d="M12 3.5L21 20H3L12 3.5z" />
      </svg>
    ),
    brand: (
      <svg viewBox="0 0 24 24" className="size-full">
        <path d="M12 3.5L21 20H3L12 3.5z" fill="#ffffff" />
      </svg>
    ),
  },
]

// The six tool-step choices (marks reused above; 'other' falls back to an icon).
const PROTOTYPE_TOOL_KEYS: PrototypeTool[] = [
  ...TOOL_MARKS.map((m) => m.key),
  'other',
]

// Per-tool link format shown as a static placeholder on the personalized step.
const TOOL_LINK: Record<ToolKey, string> = {
  'figma-make': 'make.figma.com/…',
  v0: 'v0.app/…',
  lovable: 'yourapp.lovable.app',
  framer: 'yoursite.framer.website',
  vercel: 'prototype.vercel.app',
}

// Best-effort keyword mapping for the "Other" free-text (netlify → generic).
function mapToolFromText(text: string): ToolKey | null {
  const s = text.toLowerCase()
  if (s.includes('figma')) return 'figma-make'
  if (/\bv0\b/.test(s)) return 'v0'
  if (s.includes('lovable')) return 'lovable'
  if (s.includes('framer')) return 'framer'
  if (s.includes('vercel') || s.includes('deploy')) return 'vercel'
  return null
}

// Resolve the primary tool (first real pick; else keyword-map the free text).
function resolvePrimaryTool(
  tools: PrototypeTool[],
  other: string,
): ToolKey | null {
  const firstReal = tools.find((tk): tk is ToolKey => tk !== 'other')
  if (firstReal) return firstReal
  if (tools.includes('other') && other.trim()) return mapToolFromText(other)
  return null
}

function ToolLogosRow({ highlight }: { highlight?: ToolKey | null }) {
  return (
    <div className="flex items-center gap-4 py-0.5">
      {TOOL_MARKS.map((m) => {
        const active = highlight === m.key
        return (
          <span
            key={m.key}
            title={m.name}
            className={cn(
              'inline-flex size-5 transition-colors motion-safe:duration-200',
              active
                ? 'text-foreground'
                : 'text-muted-foreground/60 hover:text-foreground',
            )}>
            {active ? m.brand : m.node}
          </span>
        )
      })}
    </div>
  )
}

// Accent "RECOMMENDED" pill with a slow diagonal shimmer sweep (CSS-only; the
// sweep is disabled under reduced motion). Shown only when a tool is recommended.
function RecommendedPill({ label }: { label: string }) {
  return (
    <span className="bg-primary text-primary-foreground relative inline-flex items-center overflow-hidden rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase">
      {label}
      <span
        aria-hidden
        className="animate-reco-shimmer pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(105deg, transparent 35%, rgba(255,255,255,0.55) 50%, transparent 65%)',
          backgroundSize: '220% 100%',
        }}
      />
    </span>
  )
}

// Calm plan-cap callout on the Create step when the API returns 402
// QUOTA_EXCEEDED — no retry framing, just upgrade or manage existing projects.
function QuotaCallout({
  quota,
  onLeave,
}: {
  quota: QuotaError
  onLeave: (path: string) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="border-border bg-muted/20 flex flex-col gap-4 rounded-2xl border p-6">
      <div className="flex items-start gap-3">
        <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
          <Rocket className="size-5" />
        </span>
        <div className="flex flex-col gap-1">
          <p className="text-base font-semibold">
            {t('onboarding.project.quota.title')}
          </p>
          <p className="text-muted-foreground text-sm">
            {t('onboarding.project.quota.body', {
              limit: quota.limit ?? 0,
              used: quota.used,
            })}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          className="h-10"
          onClick={() => onLeave(quota.upgradeUrl || '/pricing')}>
          {t('onboarding.project.quota.seePlans')}
        </Button>
        <Button variant="outline" className="h-10" onClick={() => onLeave('/')}>
          {t('onboarding.project.quota.manageProjects')}
        </Button>
      </div>
    </div>
  )
}

export default function Welcome() {
  const { t } = useTranslation()
  const navigate = useNavigate()

  const [step, setStep] = useState(1)

  // First-time-visit signal: fires once per mount, tracking that the user reached
  // step 1, so the drop-off funnel isn't blind to people who never continue past it.
  useEffect(() => {
    void authService.updateOnboarding({ step: 1 })
  }, [])
  const [roles, setRoles] = useState<OnboardingRole[]>([])
  const [roleOther, setRoleOther] = useState('')
  const [teamSize, setTeamSize] = useState<OnboardingTeamSize | null>(null)
  const [goals, setGoals] = useState<OnboardingGoal[]>([])
  const [prototypeTools, setPrototypeTools] = useState<PrototypeTool[]>([])
  const [prototypeToolOther, setPrototypeToolOther] = useState('')
  const [url, setUrl] = useState('')
  const [urlError, setUrlError] = useState(false)
  const [creating, setCreating] = useState<'url' | 'sample' | 'upload' | null>(
    null,
  )
  // Which action's create failed, so the error renders next to the button that
  // triggered it (URL field / sample card / upload) — not always under the input.
  const [createError, setCreateError] = useState<
    'url' | 'sample' | 'upload' | null
  >(null)
  const [checking, setChecking] = useState(false)
  const [preflightReason, setPreflightReason] = useState<string | null>(null)
  // Hard plan cap (402 QUOTA_EXCEEDED): retrying can't succeed, so this replaces
  // the create paths with an upgrade/manage callout instead of the retry error.
  const [quotaError, setQuotaError] = useState<QuotaError | null>(null)

  const finish = useCallback((skipped: boolean) => {
    // Fire-and-forget: never block navigation on the (best-effort) sync.
    void authService.updateOnboarding({ completed: true, skipped })
    markOnboardingDone()
  }, [])

  const skip = useCallback(() => {
    finish(true)
    navigate('/', { replace: true })
  }, [finish, navigate])

  const toggleRole = useCallback(
    (value: OnboardingRole) => {
      const deselecting = roles.includes(value)
      setRoles(
        deselecting ? roles.filter((r) => r !== value) : [...roles, value],
      )
      // Drop the free-text note once "Something else" is deselected.
      if (value === 'other' && deselecting) setRoleOther('')
    },
    [roles],
  )

  const toggleGoal = useCallback((value: OnboardingGoal) => {
    setGoals((prev) =>
      prev.includes(value) ? prev.filter((g) => g !== value) : [...prev, value],
    )
  }, [])

  const toggleTool = useCallback(
    (value: PrototypeTool) => {
      const deselecting = prototypeTools.includes(value)
      setPrototypeTools(
        deselecting
          ? prototypeTools.filter((tk) => tk !== value)
          : [...prototypeTools, value],
      )
      // Drop the free-text note once "Other" is deselected.
      if (value === 'other' && deselecting) setPrototypeToolOther('')
    },
    [prototypeTools],
  )

  // Step 2 → 3: persist role(s) + team size (both legacy + new keys), then advance.
  const continueAbout = useCallback(() => {
    void authService.updateOnboarding({
      step: 2,
      role: roles[0],
      roles,
      teamSize: teamSize ?? undefined,
      roleOther:
        roles.includes('other') && roleOther.trim()
          ? roleOther.trim()
          : undefined,
    })
    setStep(3)
  }, [roles, teamSize, roleOther])

  // Step 3 → 4: persist goal(s), then advance to the prototype-tool step.
  const continueGoal = useCallback(() => {
    void authService.updateOnboarding({ step: 3, goal: goals[0], goals })
    setStep(4)
  }, [goals])

  // Step 4 → 5: persist the prototype tool(s), then advance to Create.
  const continueTool = useCallback(() => {
    void authService.updateOnboarding({
      step: 4,
      prototypeTools,
      prototypeToolOther:
        prototypeTools.includes('other') && prototypeToolOther.trim()
          ? prototypeToolOther.trim()
          : undefined,
    })
    setStep(5)
  }, [prototypeTools, prototypeToolOther])

  const create = useCallback(
    async (
      kind: 'url' | 'sample' | 'upload',
      payload: CreateProjectPayload,
    ) => {
      setCreating(kind)
      setCreateError(null)
      setQuotaError(null)
      try {
        const project = await projectService.create(payload)
        void authService.updateOnboarding({ completed: true })
        markOnboardingDone()
        navigate(`/p/${project.slug}?tour=1`, { replace: true })
      } catch (err) {
        // The silent catch once hid a hard 402 quota cap for an hour — always log.
        if (import.meta.env.DEV)
          console.error('[onboarding] project create failed:', err)
        const quota = quotaErrorFrom(err)
        if (quota) {
          // A hard plan cap — retrying can't succeed, so surface upgrade/manage.
          setQuotaError(quota)
        } else {
          setCreateError(kind)
        }
        setCreating(null)
      }
    },
    [navigate],
  )

  // Leave the wizard for plans/projects; mark onboarding done so a guard can't
  // bounce back. External http(s) upgrade URLs use a full navigation.
  const leaveTo = useCallback(
    (path: string) => {
      markOnboardingDone()
      if (/^https?:\/\//.test(path)) window.location.href = path
      else navigate(path)
    },
    [navigate],
  )

  const submitUrl = useCallback(async () => {
    const normalized = normalizeUrl(url)
    if (!normalized) {
      setUrlError(true)
      return
    }
    setUrlError(false)
    setPreflightReason(null)

    // Preflight so a first project is never born dead. If the check itself fails —
    // older server (404), network error, or >6s — we fail forward and create anyway.
    setChecking(true)
    let verdict: SourceValidation
    try {
      verdict = await withTimeout(
        projectService.validateSource(normalized),
        6000,
      )
    } catch {
      verdict = { ok: true }
    } finally {
      setChecking(false)
    }

    if (!verdict.ok) {
      setPreflightReason(verdict.reason || 'unknown')
      return
    }

    const name = (
      verdict.title?.trim() ||
      new URL(normalized).hostname.replace(/^www\./, '')
    ).slice(0, MAX_PROJECT_NAME)
    void create('url', {
      name,
      slug: uniqueSlug(name),
      visibility: 'PRIVATE',
      workspaceId: null,
      sourceType: 'URL',
      prototypeUrl: normalized,
    })
  }, [url, create])

  const submitSample = useCallback(() => {
    void create('sample', {
      name: t('onboarding.project.sampleName'),
      slug: uniqueSlug('sample'),
      visibility: 'PRIVATE',
      workspaceId: null,
      sourceType: 'HTML',
      html: SAMPLE_PAGE_HTML,
      css: null,
      scss: null,
      cssLang: null,
    })
  }, [create, t])

  // Upload an .html (+ optional .css/.scss) — mirrors create-project-dialog's
  // bundle mechanism (splitBundle) — then create as an HTML project.
  const submitUpload = useCallback(
    async (files: File[]) => {
      const accepted = files.filter((f) => isBundleFile(f.name))
      if (!accepted.some((f) => /\.html?$/i.test(f.name))) {
        setCreateError('upload')
        return
      }
      try {
        const picked = await Promise.all(
          accepted.map(async (f) => ({ name: f.name, text: await f.text() })),
        )
        const bundle = await splitBundle(picked)
        const htmlName = accepted.find((f) => /\.html?$/i.test(f.name))?.name
        const name = (
          (htmlName ? htmlName.replace(/\.html?$/i, '').trim() : '') ||
          t('onboarding.project.sampleName')
        ).slice(0, MAX_PROJECT_NAME)
        void create('upload', {
          name,
          slug: uniqueSlug(name),
          visibility: 'PRIVATE',
          workspaceId: null,
          sourceType: 'HTML',
          html: bundle.html,
          css: bundle.css || null,
          scss: bundle.scss,
          cssLang: bundle.css ? bundle.cssLang : null,
        })
      } catch {
        setCreateError('upload')
      }
    },
    [create, t],
  )

  const progress = Math.round((step / TOTAL_STEPS) * 100)
  // First real tool pick (or a keyword-mapped free text) drives the Create step.
  const primaryTool = resolvePrimaryTool(prototypeTools, prototypeToolOther)

  return (
    <div className="bg-background relative flex min-h-svh flex-col overflow-hidden">
      <AmbientBackdrop />
      {step === 1 && <WelcomeMotifs />}

      <div className="relative z-10 flex flex-1 flex-col">
        {/* Thin progress bar */}
        <div className="bg-muted/70 h-1 w-full">
          <div
            className="bg-primary h-full motion-safe:transition-[width] motion-safe:duration-500 motion-safe:ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="flex items-center justify-between px-4 py-3 sm:px-6">
          <span className="text-muted-foreground text-xs font-medium">
            {t('onboarding.stepOf', { current: step, total: TOTAL_STEPS })}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={skip}
            className="text-muted-foreground">
            {t('onboarding.skip')}
          </Button>
        </div>

        <div className="flex flex-1 items-center justify-center overflow-y-auto px-6 py-8">
          <div
            key={step}
            className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-3 w-full max-w-lg motion-safe:duration-300 motion-safe:ease-out">
            {step === 1 && <StepWelcome onNext={() => setStep(2)} />}
            {step === 2 && (
              <StepAbout
                roles={roles}
                roleOther={roleOther}
                teamSize={teamSize}
                onToggleRole={toggleRole}
                onRoleOther={setRoleOther}
                onTeamSize={setTeamSize}
                onContinue={continueAbout}
              />
            )}
            {step === 3 && (
              <StepGoal
                goals={goals}
                onToggleGoal={toggleGoal}
                onContinue={continueGoal}
              />
            )}
            {step === 4 && (
              <StepTool
                tools={prototypeTools}
                toolOther={prototypeToolOther}
                onToggleTool={toggleTool}
                onToolOther={setPrototypeToolOther}
                onContinue={continueTool}
              />
            )}
            {step === 5 && (
              <StepProject
                url={url}
                onUrl={(v) => {
                  setUrl(v)
                  setUrlError(false)
                  setPreflightReason(null)
                  setCreateError((e) => (e === 'url' ? null : e))
                }}
                urlError={urlError}
                creating={creating}
                checking={checking}
                createError={createError}
                preflightReason={preflightReason}
                primaryTool={primaryTool}
                quotaError={quotaError}
                onSubmitUrl={submitUrl}
                onSubmitSample={submitSample}
                onSubmitUpload={submitUpload}
                onLeave={leaveTo}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ---------------------------- Ambient backdrop ---------------------------- */

// Shared, non-interactive depth layer behind every wizard step: a faded dotted
// grid, a slow-drifting accent glow (the only animated element) and a static
// cool glow. Tuned for the dark theme; scoped to this route only.
function AmbientBackdrop() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(circle, color-mix(in oklch, var(--foreground) 12%, transparent) 1px, transparent 1.4px)',
          backgroundSize: '26px 26px',
          maskImage:
            'radial-gradient(115% 85% at 50% 14%, #000 16%, transparent 72%)',
          WebkitMaskImage:
            'radial-gradient(115% 85% at 50% 14%, #000 16%, transparent 72%)',
          opacity: 0.5,
        }}
      />
      <div
        className="motion-safe:animate-ambient-float absolute top-[-16%] left-1/2 h-[560px] w-[560px] -translate-x-1/2 rounded-full blur-2xl motion-reduce:animate-none"
        style={{
          background:
            'radial-gradient(circle, color-mix(in oklch, var(--primary) 30%, transparent), transparent 68%)',
        }}
      />
      <div
        className="absolute top-[24%] right-[6%] h-[320px] w-[320px] rounded-full opacity-60 blur-3xl"
        style={{
          background:
            'radial-gradient(circle, color-mix(in oklch, oklch(0.72 0.15 200) 18%, transparent), transparent 70%)',
        }}
      />
    </div>
  )
}

/* --------------------------- Welcome motifs ------------------------------- */

// Decorative echoes of pinning — feedback pins, a comment bubble and a cursor —
// scattered asymmetrically around the hero, each gently bobbing out of phase.
// Desktop-only and disabled under reduced motion so it never clutters/distracts.
function WelcomeMotifs() {
  // Reviewer-cursor palette — each pin is a different teammate. This is an
  // owner-approved colour override scoped ONLY to these decorative motifs; the
  // number badge ink is chosen per fill for contrast.
  const pin = (n: string, ink: string) => (
    <svg viewBox="0 0 28 36" className="h-full w-full">
      <path
        d="M14 1C7.4 1 2 6.2 2 12.6 2 21 14 35 14 35s12-14 12-22.4C26 6.2 20.6 1 14 1z"
        fill="currentColor"
      />
      <text
        x="14"
        y="17"
        textAnchor="middle"
        fontSize="11"
        fontWeight="700"
        fill={ink}>
        {n}
      </text>
    </svg>
  )
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 z-0 hidden overflow-hidden motion-reduce:hidden sm:block">
      <span
        className="animate-motif-bob absolute top-[18%] left-[14%] h-11 w-9 opacity-90"
        style={{
          color: '#5b7cfa',
          animationDuration: '3.4s',
          animationDelay: '0s',
        }}>
        {pin('1', '#ffffff')}
      </span>
      <span
        className="animate-motif-bob absolute top-[16%] right-[20%] h-11 w-9 opacity-90"
        style={{
          color: '#fb7185',
          animationDuration: '3.7s',
          animationDelay: '1.1s',
        }}>
        {pin('2', '#ffffff')}
      </span>
      {/* a reviewer's cursor + their pin, sharing one colour */}
      <span
        className="animate-motif-bob absolute top-[40%] right-[9%] size-9 opacity-90"
        style={{
          color: '#14b8a6',
          animationDuration: '4.1s',
          animationDelay: '0.6s',
        }}>
        <svg viewBox="0 0 34 30" className="h-full w-full">
          <path d="M2 2l14 5.8-5.6 2L8 16 2 2z" fill="currentColor" />
          <circle cx="25" cy="21" r="4.2" fill="currentColor" />
        </svg>
      </span>
      <span
        className="animate-motif-bob absolute bottom-[20%] left-[17%] size-9 opacity-85"
        style={{
          color: '#8b5cf6',
          animationDuration: '3.9s',
          animationDelay: '0.35s',
        }}>
        <svg viewBox="0 0 30 28" className="h-full w-full">
          <path
            d="M5 3h20a3 3 0 013 3v11a3 3 0 01-3 3H13l-6 5v-5H5a3 3 0 01-3-3V6a3 3 0 013-3z"
            fill="currentColor"
          />
          <circle cx="10" cy="11.5" r="1.7" fill="var(--background)" />
          <circle cx="15" cy="11.5" r="1.7" fill="var(--background)" />
          <circle cx="20" cy="11.5" r="1.7" fill="var(--background)" />
        </svg>
      </span>
      <span
        className="animate-motif-bob absolute right-[15%] bottom-[24%] h-11 w-9 opacity-90"
        style={{
          color: '#f59e0b',
          animationDuration: '3.2s',
          animationDelay: '1.5s',
        }}>
        {pin('3', '#1c1600')}
      </span>
    </div>
  )
}

/* ----------------------------- Step 1: Welcome ---------------------------- */

function StepWelcome({ onNext }: { onNext: () => void }) {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col items-center gap-5 text-center">
      <div
        style={stagger(0)}
        className={cn(
          'relative flex items-center justify-center py-3',
          RISE,
          'motion-safe:duration-500',
        )}>
        {/* Faint concentric rings, proportionate to the (now larger) mark. */}
        <span
          aria-hidden
          className="border-primary/10 absolute size-60 rounded-full border"
        />
        <span
          aria-hidden
          className="border-primary/15 absolute size-40 rounded-full border"
        />
        {/* The real Markloop mark (same asset the app shell uses), scaled up. */}
        <img
          src="/markloop-logo.svg"
          alt="Markloop"
          className="ring-primary/10 relative size-24 rounded-2xl shadow-xl ring-1"
        />
      </div>
      <span
        style={stagger(1)}
        className={cn(
          'text-primary text-xs font-semibold tracking-wide uppercase',
          RISE,
          'motion-safe:duration-500',
        )}>
        {t('onboarding.welcome.eyebrow')}
      </span>
      <h1
        style={stagger(2)}
        className={cn(
          'font-heading max-w-md text-3xl leading-tight font-semibold tracking-tight sm:text-4xl',
          RISE,
          'motion-safe:duration-500',
        )}>
        {t('onboarding.welcome.title')}
      </h1>
      <p
        style={stagger(3)}
        className={cn(
          'text-muted-foreground max-w-sm text-base',
          RISE,
          'motion-safe:duration-500',
        )}>
        {t('onboarding.welcome.subtitle')}
      </p>
      <Button
        style={stagger(4)}
        size="lg"
        onClick={onNext}
        className={cn(
          'mt-2 h-11 gap-2 px-6 text-base',
          RISE,
          'motion-safe:duration-500',
        )}>
        {t('onboarding.welcome.cta')}
        <ArrowRight className="size-4" />
      </Button>
    </div>
  )
}

/* ---------------------------- Step 2: About you --------------------------- */

function StepAbout({
  roles,
  roleOther,
  teamSize,
  onToggleRole,
  onRoleOther,
  onTeamSize,
  onContinue,
}: {
  roles: OnboardingRole[]
  roleOther: string
  teamSize: OnboardingTeamSize | null
  onToggleRole: (r: OnboardingRole) => void
  onRoleOther: (v: string) => void
  onTeamSize: (s: OnboardingTeamSize) => void
  onContinue: () => void
}) {
  const { t } = useTranslation()
  const otherActive = roles.includes('other')
  const otherRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (otherActive) otherRef.current?.focus()
  }, [otherActive])

  // role(s) picked → 50%, team size picked → the remaining 50%.
  const fill = (roles.length ? 50 : 0) + (teamSize ? 50 : 0)

  return (
    <div className="flex flex-col gap-7">
      <StepHeading
        title={t('onboarding.about.title')}
        subtitle={t('onboarding.about.subtitle')}
      />

      <div className="flex flex-col gap-2.5">
        <p className="text-sm font-medium">{t('onboarding.about.roleLabel')}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {ROLES.map(({ value, icon: Icon }, i) => {
            const active = roles.includes(value)
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => onToggleRole(value)}
                style={stagger(i)}
                className={cn(
                  'relative flex cursor-pointer flex-col items-center gap-2 rounded-xl border p-3 text-center transition-all motion-safe:duration-200',
                  RISE,
                  active
                    ? 'border-primary bg-primary/10 ring-primary/40 ring-1'
                    : 'border-border hover:bg-muted/50 hover:-translate-y-0.5',
                )}>
                <SelectCheck show={active} />
                <Icon
                  className={cn(
                    'size-5',
                    active ? 'text-primary' : 'text-muted-foreground',
                  )}
                />
                <span className="text-xs font-medium">
                  {t(`onboarding.about.role.${value}`)}
                </span>
              </button>
            )
          })}
        </div>

        {otherActive && (
          <div className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-300">
            <Input
              ref={otherRef}
              value={roleOther}
              onChange={(e) => onRoleOther(e.target.value)}
              placeholder={t('onboarding.about.roleOtherPlaceholder')}
              maxLength={80}
              className="h-10"
            />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2.5">
        <p className="text-sm font-medium">{t('onboarding.about.teamLabel')}</p>
        <div className="bg-muted/40 flex gap-1 rounded-xl border p-1">
          {TEAM_SIZES.map((value) => {
            const active = teamSize === value
            return (
              <button
                key={value}
                type="button"
                onClick={() => onTeamSize(value)}
                className={cn(
                  'flex-1 cursor-pointer rounded-lg px-2 py-2 text-sm font-medium transition-all motion-safe:duration-200',
                  active
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}>
                {t(`onboarding.about.team.${value}`)}
              </button>
            )
          })}
        </div>
      </div>

      <LiquidButton
        fill={fill}
        label={t('onboarding.continue')}
        onClick={onContinue}
      />
    </div>
  )
}

/* ------------------------------ Step 3: Goal ------------------------------ */

function StepGoal({
  goals,
  onToggleGoal,
  onContinue,
}: {
  goals: OnboardingGoal[]
  onToggleGoal: (g: OnboardingGoal) => void
  onContinue: () => void
}) {
  const { t } = useTranslation()
  const fill = goals.length ? 100 : 0

  return (
    <div className="flex flex-col gap-7">
      <StepHeading
        title={t('onboarding.goal.title')}
        subtitle={t('onboarding.goal.subtitle')}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {GOALS.map(({ value, icon: Icon }, i) => {
          const active = goals.includes(value)
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              onClick={() => onToggleGoal(value)}
              style={stagger(i)}
              className={cn(
                'relative flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-left transition-all motion-safe:duration-200',
                RISE,
                active
                  ? 'border-primary bg-primary/10 ring-primary/40 ring-1'
                  : 'border-border hover:bg-muted/50 hover:-translate-y-0.5',
              )}>
              <SelectCheck show={active} />
              <span
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-lg',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground',
                )}>
                <Icon className="size-4" />
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-medium">
                  {t(`onboarding.goal.options.${value}.title`)}
                </span>
                <span className="text-muted-foreground text-xs leading-relaxed">
                  {t(`onboarding.goal.options.${value}.desc`)}
                </span>
              </span>
            </button>
          )
        })}
      </div>

      <LiquidButton
        fill={fill}
        label={t('onboarding.continue')}
        onClick={onContinue}
      />
    </div>
  )
}

/* -------------------------- Step 4: Prototype tool ------------------------ */

function StepTool({
  tools,
  toolOther,
  onToggleTool,
  onToolOther,
  onContinue,
}: {
  tools: PrototypeTool[]
  toolOther: string
  onToggleTool: (t: PrototypeTool) => void
  onToolOther: (v: string) => void
  onContinue: () => void
}) {
  const { t } = useTranslation()
  const otherActive = tools.includes('other')
  const otherRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (otherActive) otherRef.current?.focus()
  }, [otherActive])
  const fill = tools.length ? 100 : 0

  return (
    <div className="flex flex-col gap-7">
      <StepHeading
        title={t('onboarding.tool.title')}
        subtitle={t('onboarding.tool.subtitle')}
      />
      <div className="flex flex-col gap-2.5">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {PROTOTYPE_TOOL_KEYS.map((key, i) => {
            const active = tools.includes(key)
            const entry = TOOL_MARKS.find((m) => m.key === key)
            const mark = entry ? (active ? entry.brand : entry.node) : null
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => onToggleTool(key)}
                style={stagger(i)}
                className={cn(
                  'relative flex cursor-pointer flex-col items-center gap-2 rounded-xl border p-3 text-center transition-all motion-safe:duration-200',
                  RISE,
                  active
                    ? 'border-primary bg-primary/10 ring-primary/40 ring-1'
                    : 'border-border hover:bg-muted/50 hover:-translate-y-0.5',
                )}>
                <SelectCheck show={active} />
                <span
                  className={cn(
                    'inline-flex size-6 items-center justify-center',
                    active ? 'text-foreground' : 'text-muted-foreground',
                  )}>
                  {mark ?? <MoreHorizontal className="size-5" />}
                </span>
                <span className="text-xs font-medium">
                  {t(`onboarding.tool.options.${key}`)}
                </span>
              </button>
            )
          })}
        </div>
        {otherActive && (
          <div className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-300">
            <Input
              ref={otherRef}
              value={toolOther}
              onChange={(e) => onToolOther(e.target.value)}
              placeholder={t('onboarding.tool.otherPlaceholder')}
              maxLength={80}
              className="h-10"
            />
          </div>
        )}
      </div>
      <LiquidButton
        fill={fill}
        label={t('onboarding.continue')}
        onClick={onContinue}
      />
    </div>
  )
}

/* --------------------------- Step 5: First project ------------------------ */

function StepProject({
  url,
  onUrl,
  urlError,
  creating,
  checking,
  createError,
  preflightReason,
  primaryTool,
  quotaError,
  onSubmitUrl,
  onSubmitSample,
  onSubmitUpload,
  onLeave,
}: {
  url: string
  onUrl: (v: string) => void
  urlError: boolean
  creating: 'url' | 'sample' | 'upload' | null
  checking: boolean
  createError: 'url' | 'sample' | 'upload' | null
  preflightReason: string | null
  primaryTool: ToolKey | null
  quotaError: QuotaError | null
  onSubmitUrl: () => void
  onSubmitSample: () => void
  onSubmitUpload: (files: File[]) => void
  onLeave: (path: string) => void
}) {
  const { t } = useTranslation()
  const busy = creating !== null || checking
  const fileRef = useRef<HTMLInputElement>(null)

  // When the tool step gave us a primary tool, personalize: a static
  // tool-specific placeholder + helper (no rotation). Otherwise the placeholder
  // cycles prototype-tool domains while the field is empty and unfocused; it
  // freezes under reduced motion / on focus / once the user types.
  const staticPlaceholder = primaryTool ? TOOL_LINK[primaryTool] : null
  const reduce = usePrefersReducedMotion()
  const [urlFocused, setUrlFocused] = useState(false)
  const [phIndex, setPhIndex] = useState(0)
  const rotating = !staticPlaceholder && !url && !urlFocused
  useEffect(() => {
    if (!rotating || reduce) return
    const id = setInterval(
      () => setPhIndex((i) => (i + 1) % PROTOTYPE_DOMAINS.length),
      2500,
    )
    return () => clearInterval(id)
  }, [rotating, reduce])
  const currentDomain =
    staticPlaceholder ??
    (reduce ? PROTOTYPE_DOMAINS[0] : PROTOTYPE_DOMAINS[phIndex])
  const helpText = primaryTool
    ? t(`onboarding.project.toolHelp.${primaryTool}`)
    : t('onboarding.project.urlHelp')

  // Human copy per machine reason, with a calm catch-all default.
  const reasonMsg = preflightReason
    ? t(`onboarding.project.preflight.${preflightReason}`, {
        defaultValue: t('onboarding.project.preflight.unknown'),
      })
    : null

  // Hard plan cap: none of the create paths can succeed, so replace them with a
  // calm upgrade/manage callout (no retry framing).
  if (quotaError) {
    return (
      <div className="flex flex-col gap-6">
        <QuotaCallout quota={quotaError} onLeave={onLeave} />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <StepHeading
        title={t('onboarding.project.title')}
        subtitle={t('onboarding.project.subtitle')}
      />

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <label htmlFor="ob-url" className="text-sm font-medium">
            {t('onboarding.project.urlLabel')}
          </label>
          {primaryTool && (
            <RecommendedPill label={t('onboarding.project.recommended')} />
          )}
        </div>
        <ToolLogosRow highlight={primaryTool} />
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Input
              id="ob-url"
              value={url}
              onChange={(e) => onUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !busy) onSubmitUrl()
              }}
              onFocus={() => setUrlFocused(true)}
              onBlur={() => setUrlFocused(false)}
              // Real placeholder (transparent) keeps a11y; the visible one is the
              // animated overlay below.
              placeholder={currentDomain}
              aria-invalid={urlError}
              disabled={busy}
              className={cn(
                'h-10 w-full placeholder:text-transparent',
                urlError && 'animate-shake',
              )}
            />
            {!url && (
              <span
                key={currentDomain}
                aria-hidden
                className="text-muted-foreground motion-safe:animate-in motion-safe:fade-in pointer-events-none absolute top-1/2 left-3 max-w-[calc(100%-1.5rem)] -translate-y-1/2 truncate text-base motion-safe:duration-500 md:text-sm">
                {currentDomain}
              </span>
            )}
          </div>
          <Button
            onClick={onSubmitUrl}
            disabled={busy}
            className="h-10 gap-2 px-5">
            {checking || creating === 'url' ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <ArrowRight className="size-4" />
            )}
            {checking
              ? t('onboarding.project.checking')
              : creating === 'url'
                ? t('onboarding.project.creating')
                : t('onboarding.project.create')}
          </Button>
        </div>
        <p className="text-muted-foreground text-xs">{helpText}</p>
        {urlError && (
          <p className="text-destructive text-xs">
            {t('onboarding.project.urlInvalid')}
          </p>
        )}
        {createError === 'url' && (
          <p className="text-destructive text-xs">
            {t('onboarding.project.createFail')}
          </p>
        )}

        {/* Preflight said the site can't be loaded: keep the URL, explain calmly,
            and offer the sample page as a one-click way forward. */}
        {preflightReason && (
          <div className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 mt-1 flex flex-col gap-2 motion-safe:duration-300">
            <p className="text-destructive text-xs">{reasonMsg}</p>
            <button
              type="button"
              onClick={onSubmitSample}
              disabled={busy}
              className="border-primary/40 bg-primary/10 hover:bg-primary/15 flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all disabled:pointer-events-none disabled:opacity-60 motion-safe:duration-200">
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-medium">
                  {t('onboarding.project.fallbackTitle')}
                </span>
                <span className="text-muted-foreground text-xs">
                  {t('onboarding.project.fallbackDesc')}
                </span>
              </span>
              {creating === 'sample' ? (
                <Loader2 className="text-primary size-4 shrink-0 animate-spin" />
              ) : (
                <ArrowRight className="text-primary size-4 shrink-0" />
              )}
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        <span className="bg-border h-px flex-1" />
        <span className="text-muted-foreground text-xs">
          {t('onboarding.project.orDivider')}
        </span>
        <span className="bg-border h-px flex-1" />
      </div>

      {/* The sample card owns its own failure state so the error lands here,
          next to the button the user actually clicked. Stays clickable to retry. */}
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={onSubmitSample}
          disabled={busy}
          className={cn(
            'flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-4 text-left transition-all disabled:pointer-events-none disabled:opacity-60 motion-safe:duration-200',
            createError === 'sample'
              ? 'border-destructive/50 bg-destructive/5 hover:bg-destructive/10'
              : 'border-border hover:bg-muted/50',
          )}>
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-medium">
              {t('onboarding.project.sample')}
            </span>
            <span className="text-muted-foreground text-xs">
              {t('onboarding.project.sampleHint')}
            </span>
          </span>
          {creating === 'sample' ? (
            <Loader2 className="text-muted-foreground size-4 shrink-0 animate-spin" />
          ) : (
            <ArrowRight className="text-muted-foreground size-4 shrink-0" />
          )}
        </button>
        {createError === 'sample' && (
          <p className="text-destructive motion-safe:animate-in motion-safe:fade-in text-xs motion-safe:duration-200">
            {t('onboarding.project.sampleFail')}
          </p>
        )}
      </div>

      {/* Third path: upload an HTML file (own scoped error, like the sample card). */}
      <div className="flex flex-col gap-2">
        <input
          ref={fileRef}
          type="file"
          accept=".html,.htm"
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ''
            if (files.length) onSubmitUpload(files)
          }}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className={cn(
            'flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-4 text-left transition-all disabled:pointer-events-none disabled:opacity-60 motion-safe:duration-200',
            createError === 'upload'
              ? 'border-destructive/50 bg-destructive/5 hover:bg-destructive/10'
              : 'border-border hover:bg-muted/50',
          )}>
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-medium">
              {t('onboarding.project.upload')}
            </span>
            <span className="text-muted-foreground text-xs">
              {t('onboarding.project.uploadHint')}
            </span>
          </span>
          {creating === 'upload' ? (
            <Loader2 className="text-muted-foreground size-4 shrink-0 animate-spin" />
          ) : (
            <Upload className="text-muted-foreground size-4 shrink-0" />
          )}
        </button>
        {createError === 'upload' && (
          <p className="text-destructive motion-safe:animate-in motion-safe:fade-in text-xs motion-safe:duration-200">
            {t('onboarding.project.uploadFail')}
          </p>
        )}
      </div>
    </div>
  )
}

/* -------------------------------- Shared ---------------------------------- */

function StepHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">
        {title}
      </h1>
      <p className="text-muted-foreground text-sm">{subtitle}</p>
    </div>
  )
}

// Corner check badge shown on a selected multi-select card.
function SelectCheck({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <span
      aria-hidden
      className="bg-primary text-primary-foreground motion-safe:animate-in motion-safe:zoom-in-75 absolute top-1.5 right-1.5 flex size-4 items-center justify-center rounded-full motion-safe:duration-200">
      <Check className="size-3" strokeWidth={3} />
    </span>
  )
}

// "Continue" CTA that fills with an accent liquid as the step completes. It is
// only clickable at 100%; the wavy surface + rise are disabled under
// prefers-reduced-motion (the fill snaps to its value instead).
function LiquidButton({
  fill,
  label,
  onClick,
}: {
  fill: number
  label: string
  onClick: () => void
}) {
  const full = fill >= 100
  return (
    <button
      type="button"
      onClick={full ? onClick : undefined}
      disabled={!full}
      aria-disabled={!full}
      className={cn(
        'relative isolate mt-1 h-12 w-full overflow-hidden rounded-xl border transition-all motion-safe:duration-300',
        full
          ? 'border-primary cursor-pointer hover:-translate-y-0.5'
          : 'border-border cursor-not-allowed',
      )}>
      {/* Rising liquid body (desaturated accent). */}
      <span
        aria-hidden
        className="bg-primary/80 absolute inset-x-0 bottom-0 z-0 motion-safe:transition-[height] motion-safe:duration-500 motion-safe:ease-out"
        style={{ height: `${fill}%` }}>
        {fill > 0 && (
          <>
            <span className="animate-liquid-wave-a absolute -top-2 left-0 h-3 w-[200%] motion-reduce:hidden">
              <svg
                viewBox="0 0 1200 40"
                preserveAspectRatio="none"
                className="fill-primary/80 h-full w-full">
                <path d="M0 20 C150 4 150 4 300 20 S450 36 600 20 S750 4 900 20 S1050 36 1200 20 V40 H0 Z" />
              </svg>
            </span>
            <span className="animate-liquid-wave-b absolute -top-1.5 left-0 h-3 w-[200%] opacity-50 motion-reduce:hidden">
              <svg
                viewBox="0 0 1200 40"
                preserveAspectRatio="none"
                className="fill-primary h-full w-full">
                <path d="M0 20 C150 36 150 36 300 20 S450 4 600 20 S750 36 900 20 S1050 4 1200 20 V40 H0 Z" />
              </svg>
            </span>
          </>
        )}
      </span>

      <span
        className={cn(
          'relative z-10 flex h-full items-center justify-center gap-2 text-sm font-semibold transition-colors motion-safe:duration-300',
          full ? 'text-primary-foreground' : 'text-foreground/70',
        )}>
        {label}
        <ArrowRight className="size-4" />
      </span>
    </button>
  )
}
