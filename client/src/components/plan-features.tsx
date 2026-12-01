import { type Plan } from '@/services/billingService'
import { Check, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

function formatBytes(bytes: number | null, unlimited: string): string {
  if (bytes === null) return unlimited
  const gb = bytes / (1024 * 1024 * 1024)
  if (gb >= 1) return `${gb % 1 === 0 ? gb : gb.toFixed(1)} GB`
  const mb = bytes / (1024 * 1024)
  return `${Math.round(mb)} MB`
}

export function PlanFeatureList({ plan }: { plan: Plan }) {
  const { t } = useTranslation()
  const unlimited = t('billing.unlimited')

  const rows: { ok: boolean; label: string }[] = [
    {
      ok: true,
      label:
        plan.maxProjects === null
          ? t('billing.feature.projectsUnlimited')
          : t('billing.feature.projects', { count: plan.maxProjects }),
    },
    {
      ok: plan.features.canUseAiFix,
      label:
        plan.maxAiFixesMonthly === null && plan.features.canUseAiFix
          ? t('billing.feature.aiFixesUnlimited')
          : plan.features.canUseAiFix
            ? t('billing.feature.aiFixes', { count: plan.maxAiFixesMonthly })
            : t('billing.feature.aiFixesNone'),
    },
    {
      ok: plan.features.canCreateVersion,
      label: plan.features.canCreateVersion
        ? t('billing.feature.versions')
        : t('billing.feature.noVersions'),
    },
    {
      ok: true,
      label: t('billing.feature.storage', {
        size: formatBytes(plan.maxStorageBytes, unlimited),
      }),
    },
    {
      ok: true,
      label: t('billing.feature.apiKeys', {
        count: plan.maxApiKeys === null ? unlimited : plan.maxApiKeys,
      }),
    },
    {
      ok: plan.features.canWatch,
      label:
        plan.maxConcurrentWatch === null
          ? t('billing.feature.watchUnlimited')
          : t('billing.feature.watch', { count: plan.maxConcurrentWatch }),
    },
  ]

  // Paid tiers inherit the lower tier → an "Everything in X, plus:" line, like familiar SaaS pricing tables.
  const inheritsFrom: Record<Plan['tier'], string | null> = {
    FREE: null,
    PRO: 'Free',
    MAX: 'Pro',
  }
  const plus = inheritsFrom[plan.tier]

  return (
    <div className="flex flex-col gap-3 text-sm">
      {plus && (
        <p className="text-muted-foreground">
          {t('billing.everythingIn', { plan: plus })}
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {rows.map((row, i) => (
          <li key={i} className="flex items-center gap-3">
            {row.ok ? (
              <Check
                className="text-primary size-4 shrink-0"
                strokeWidth={2.5}
              />
            ) : (
              <X className="text-muted-foreground/60 size-4 shrink-0" />
            )}
            <span
              className={row.ok ? '' : 'text-muted-foreground line-through'}>
              {row.label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
