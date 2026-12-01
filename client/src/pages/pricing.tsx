import { PageTitle } from '@/components/page-title'
import { PlanCard } from '@/components/plan-card'
import { PromoBanner } from '@/components/promo-banner'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/auth-context'
import { queryKeys } from '@/lib/query-keys'
import { apiErrorMessage } from '@/lib/utils'
import {
  billingService,
  type Plan,
  type PlanTier,
} from '@/services/billingService'
import { useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

export default function Pricing() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [checkingOut, setCheckingOut] = useState<PlanTier | null>(null)

  const { data: plans = [], isLoading: loading } = useQuery({
    queryKey: queryKeys.plans(),
    queryFn: () => billingService.listPlans(),
    staleTime: 5 * 60_000,
  })

  // Current plan (best-effort): only when logged in; skip for guests.
  const { data: sub } = useQuery({
    queryKey: queryKeys.subscription(),
    queryFn: () => billingService.getSubscription(),
    enabled: !!user,
    retry: false,
  })
  const currentTier = sub?.tier ?? null
  const hasPaidPlan = currentTier !== null && currentTier !== 'FREE'

  const onChoose = async (plan: Plan) => {
    if (!user) {
      navigate('/login')
      return
    }
    // Users with a paid plan: route all changes through the management page (avoid creating a second sub).
    if (hasPaidPlan) {
      navigate('/subscription')
      return
    }
    setCheckingOut(plan.tier)
    try {
      const url = await billingService.checkout(plan.tier)
      window.location.assign(url)
    } catch (err) {
      toast.error(apiErrorMessage(err, t('billing.tab.checkoutFail')))
      setCheckingOut(null)
    }
  }

  const renderFooter = (plan: Plan) => {
    const isCurrent = plan.tier === currentTier
    if (isCurrent) {
      return (
        <Button variant="outline" className="w-full" disabled>
          {t('billing.currentPlan')}
        </Button>
      )
    }
    if (plan.tier === 'FREE') {
      return hasPaidPlan ? (
        <Button
          variant="outline"
          className="w-full"
          onClick={() => navigate('/subscription')}>
          {t('billing.manage.downgrade')}
        </Button>
      ) : (
        <Button variant="outline" className="w-full" disabled>
          {t('billing.currentPlan')}
        </Button>
      )
    }
    return (
      <Button
        className="w-full"
        variant={plan.tier === 'PRO' ? 'default' : 'outline'}
        disabled={checkingOut !== null}
        onClick={() => void onChoose(plan)}>
        {checkingOut === plan.tier && <Loader2 className="animate-spin" />}
        {t('billing.choosePlan')}
      </Button>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-6 py-12 md:py-16">
      <PageTitle title={t('billing.pricingTitle')} />
      <header className="text-center">
        <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
          {t('billing.pricingTitle')}
        </h1>
        <p className="text-muted-foreground mx-auto mt-3 max-w-md">
          {t('billing.pricingSubtitle')}
        </p>
      </header>

      <div className="mx-auto w-full max-w-2xl">
        <PromoBanner enabled={!!user && !hasPaidPlan} />
      </div>

      {loading ? (
        <div className="text-muted-foreground flex justify-center py-20">
          <Loader2 className="animate-spin" />
        </div>
      ) : (
        <div className="grid items-stretch gap-6 px-1 pt-4 md:grid-cols-3">
          {plans.map((plan) => {
            const popular = plan.tier === 'PRO'
            return (
              <PlanCard
                key={plan.tier}
                plan={plan}
                highlighted={popular}
                badge={popular ? t('billing.mostPopular') : null}
                footer={renderFooter(plan)}
              />
            )
          })}
        </div>
      )}
    </div>
  )
}
