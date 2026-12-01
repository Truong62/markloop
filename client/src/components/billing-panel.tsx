import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { UsageBar } from '@/components/usage-bar'
import { queryKeys } from '@/lib/query-keys'
import { apiErrorMessage } from '@/lib/utils'
import { billingService } from '@/services/billingService'
import { useQuery } from '@tanstack/react-query'
import { CreditCard, Loader2, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

export function BillingPanel() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  const { data: sub, isLoading: loading } = useQuery({
    queryKey: queryKeys.subscription(),
    queryFn: () => billingService.getSubscription(),
  })

  const openPortal = async () => {
    setBusy(true)
    try {
      const url = await billingService.portal()
      window.location.href = url
    } catch (err) {
      toast.error(apiErrorMessage(err, t('billing.tab.portalFail')))
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="text-muted-foreground flex justify-center py-12">
        <Loader2 className="animate-spin" />
      </div>
    )
  }

  if (!sub) return null

  const isFree = sub.tier === 'FREE'

  return (
    <Card className="max-w-xl gap-4 p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="text-muted-foreground size-4" />
          <div>
            <p className="text-sm font-medium">{t('billing.tab.planLabel')}</p>
            <div className="mt-0.5 flex items-center gap-2">
              <Badge variant={isFree ? 'secondary' : 'default'}>
                {sub.tier}
              </Badge>
              <span className="text-muted-foreground text-xs">
                {sub.status}
              </span>
            </div>
          </div>
        </div>
        {isFree ? (
          <Button size="sm" onClick={() => navigate('/pricing')}>
            {t('billing.tab.upgrade')}
          </Button>
        ) : (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void openPortal()}>
            {busy ? <Loader2 className="animate-spin" /> : <CreditCard />}
            {t('billing.tab.manage')}
          </Button>
        )}
      </div>

      <Separator />

      <div className="flex flex-col gap-4">
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          {t('billing.tab.usage')}
        </p>
        <UsageBar label={t('billing.tab.aiFixes')} metric={sub.usage.aiFixes} />
        <UsageBar
          label={t('billing.tab.projects')}
          metric={sub.usage.projects}
        />
        <UsageBar label={t('billing.tab.apiKeys')} metric={sub.usage.apiKeys} />
      </div>

      {isFree && (
        <Button
          variant="ghost"
          className="w-fit px-0 text-sm"
          onClick={() => navigate('/pricing')}>
          {t('billing.tab.viewPlans')} →
        </Button>
      )}
    </Card>
  )
}
