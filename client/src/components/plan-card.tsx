import { PlanFeatureList } from '@/components/plan-features'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { formatPrice, type Plan } from '@/services/billingService'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

// Shared plan card for /pricing and /subscription. `footer` is the per-page action button.
// Intercom/Crisp-style layout: name + description → price → CTA → feature list (CTA sits ABOVE the features).
export function PlanCard({
  plan,
  highlighted,
  badge,
  footer,
}: {
  plan: Plan
  highlighted?: boolean
  badge?: string | null
  footer: ReactNode
}) {
  const { t } = useTranslation()

  return (
    <div className="relative h-full">
      {badge && (
        <div className="absolute -top-3 left-1/2 z-10 -translate-x-1/2">
          <span className="bg-primary text-primary-foreground inline-flex items-center rounded-full px-3 py-1 text-xs font-medium shadow-sm">
            {badge}
          </span>
        </div>
      )}
      <Card
        className={cn(
          'flex h-full flex-col gap-0 rounded-xl p-6 transition-colors',
          highlighted ? 'border-primary/50 shadow-sm' : 'hover:border-border',
        )}>
        <h3 className="font-heading text-2xl font-semibold tracking-tight">
          {plan.name}
        </h3>
        <p className="text-muted-foreground mt-1.5 text-sm leading-snug">
          {t(`billing.tagline.${plan.tier}`)}
        </p>

        <p className="mt-6 flex items-baseline gap-1">
          <span className="text-primary text-4xl font-bold tracking-tight">
            {formatPrice(plan.priceMonthly)}
          </span>
          <span className="text-muted-foreground text-sm">
            {t('billing.perMonth')}
          </span>
        </p>

        <div className="mt-6">{footer}</div>

        <div className="mt-6 border-t pt-6">
          <PlanFeatureList plan={plan} />
        </div>
      </Card>
    </div>
  )
}
