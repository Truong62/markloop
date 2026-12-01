import { type UsageMetric } from '@/services/billingService'
import { useTranslation } from 'react-i18next'

export function UsageBar({
  label,
  metric,
}: {
  label: string
  metric: UsageMetric
}) {
  const { t } = useTranslation()
  const unlimited = metric.limit === null
  const pct = unlimited
    ? 0
    : Math.min(
        100,
        Math.round((metric.used / Math.max(metric.limit!, 1)) * 100),
      )
  const danger = !unlimited && pct >= 90
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span
          className={`tabular-nums ${danger ? 'text-destructive font-medium' : 'font-medium'}`}>
          {unlimited
            ? t('billing.tab.unlimitedUsed', { used: metric.used })
            : t('billing.tab.ofLimit', {
                used: metric.used,
                limit: metric.limit,
              })}
        </span>
      </div>
      <div className="bg-muted h-2 overflow-hidden rounded-full">
        <div
          className={`h-full rounded-full transition-all duration-500 ${danger ? 'bg-destructive' : 'bg-primary'}`}
          style={{
            width: unlimited
              ? '8%'
              : `${Math.max(pct, metric.used > 0 ? 4 : 0)}%`,
          }}
        />
      </div>
    </div>
  )
}
