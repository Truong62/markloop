import { PageTitle } from '@/components/page-title'
import { PlanCard } from '@/components/plan-card'
import { PromoBanner } from '@/components/promo-banner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { UsageBar } from '@/components/usage-bar'
import { queryKeys } from '@/lib/query-keys'
import { apiErrorMessage } from '@/lib/utils'
import {
  billingService,
  PLAN_RANK,
  type Plan,
  type PlanTier,
} from '@/services/billingService'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CreditCard, Loader2, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

function formatDate(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString()
}

type PendingAction =
  | { kind: 'cancel' }
  | { kind: 'change'; tier: PlanTier; upgrade: boolean }

export default function SubscriptionPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  // Which action is running: blocks concurrent actions + shows the spinner only on the right button.
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingAction | null>(null)

  const { data: sub, isLoading: subLoading } = useQuery({
    queryKey: queryKeys.subscription(),
    queryFn: () => billingService.getSubscription(),
  })
  const { data: plans = [], isLoading: plansLoading } = useQuery({
    queryKey: queryKeys.plans(),
    queryFn: () => billingService.listPlans(),
    staleTime: 5 * 60_000,
  })
  const loading = subLoading || plansLoading

  const redirect = async (
    key: string,
    get: () => Promise<string>,
    failMsg: string,
  ) => {
    setBusyKey(key)
    try {
      window.location.assign(await get())
    } catch (err) {
      toast.error(apiErrorMessage(err, t(failMsg)))
      setBusyKey(null)
    }
  }

  const runAction = async (
    key: string,
    fn: () => Promise<void>,
    successMsg: string,
  ) => {
    setBusyKey(key)
    try {
      await fn()
      await queryClient.invalidateQueries({
        queryKey: queryKeys.subscription(),
      })
      toast.success(successMsg)
    } catch (err) {
      toast.error(apiErrorMessage(err, t('billing.manage.changeFail')))
    } finally {
      setBusyKey(null)
      setPending(null)
    }
  }

  const confirmPending = () => {
    if (!pending) return
    if (pending.kind === 'cancel') {
      void runAction(
        'confirm',
        () => billingService.cancel(),
        t('billing.manage.canceledToast'),
      )
    } else {
      void runAction(
        'confirm',
        () => billingService.changePlan(pending.tier),
        t('billing.manage.changedToast'),
      )
    }
  }

  if (loading) {
    return (
      <div className="text-muted-foreground flex justify-center py-20">
        <Loader2 className="animate-spin" />
      </div>
    )
  }
  if (!sub) return null

  const current = sub.tier
  const isFree = current === 'FREE'
  const onPaidPlan = !isFree
  const busy = busyKey !== null

  const renderFooter = (plan: Plan) => {
    const target = plan.tier
    const isCurrent = target === current

    if (isCurrent) {
      // Already on this plan: offer "Resume" if cancellation is scheduled, otherwise disable.
      if (sub.cancelAtPeriodEnd && !isFree) {
        return (
          <Button
            className="w-full"
            disabled={busy}
            onClick={() =>
              void runAction(
                'resume',
                () => billingService.resume(),
                t('billing.manage.resumedToast'),
              )
            }>
            {busyKey === 'resume' && <Loader2 className="animate-spin" />}
            {t('billing.manage.resume')}
          </Button>
        )
      }
      return (
        <Button variant="outline" className="w-full" disabled>
          {t('billing.currentPlan')}
        </Button>
      )
    }

    // Downgrade to Free = cancel at period end. If already scheduled, disable (avoid canceling twice) + change the label to clarify why.
    if (target === 'FREE') {
      return (
        <Button
          variant="outline"
          className="w-full"
          disabled={busy || !onPaidPlan || sub.cancelAtPeriodEnd}
          onClick={() => setPending({ kind: 'cancel' })}>
          {!onPaidPlan
            ? t('billing.currentPlan')
            : sub.cancelAtPeriodEnd
              ? t('billing.manage.downgradeScheduled')
              : t('billing.manage.downgrade')}
        </Button>
      )
    }

    // Paid plan different from the current one: Free → new purchase (checkout); already paid → change plan in-app.
    const upgrade = PLAN_RANK[target] > PLAN_RANK[current]
    const checkoutKey = `checkout:${target}`
    return (
      <Button
        className="w-full"
        variant={target === 'PRO' ? 'default' : 'outline'}
        disabled={busy}
        onClick={
          onPaidPlan
            ? () => setPending({ kind: 'change', tier: target, upgrade })
            : () =>
                void redirect(
                  checkoutKey,
                  () => billingService.checkout(target),
                  'billing.tab.checkoutFail',
                )
        }>
        {busyKey === checkoutKey && <Loader2 className="animate-spin" />}
        {onPaidPlan
          ? upgrade
            ? t('billing.manage.upgrade')
            : t('billing.manage.downgrade')
          : t('billing.choosePlan')}
      </Button>
    )
  }

  const periodLabel = !sub.currentPeriodEnd
    ? ''
    : sub.cancelAtPeriodEnd
      ? t('billing.manage.cancelsOn', {
          date: formatDate(sub.currentPeriodEnd),
          tier: current,
        })
      : !isFree
        ? t('billing.manage.renewsOn', {
            date: formatDate(sub.currentPeriodEnd),
          })
        : ''

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-10">
      <PageTitle title={t('billing.manage.title')} />
      <header>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          {t('billing.manage.title')}
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {t('billing.manage.subtitle')}
        </p>
      </header>

      <PromoBanner enabled={!loading && sub.tier === 'FREE'} />

      <Card className="gap-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                isFree
                  ? 'bg-muted text-muted-foreground'
                  : 'bg-primary/10 text-primary'
              }`}>
              <Sparkles className="size-5" />
            </span>
            <div>
              <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                {t('billing.tab.planLabel')}
              </p>
              <div className="mt-1 flex items-center gap-2">
                <span className="font-heading text-lg font-semibold">
                  {current}
                </span>
                <Badge variant={isFree ? 'secondary' : 'default'}>
                  {sub.status === 'ACTIVE'
                    ? t('billing.activeBadge')
                    : sub.status}
                </Badge>
              </div>
              {periodLabel && (
                <p className="text-muted-foreground mt-1 text-xs">
                  {periodLabel}
                </p>
              )}
            </div>
          </div>
          {onPaidPlan && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() =>
                void redirect(
                  'portal',
                  () => billingService.portal(),
                  'billing.tab.portalFail',
                )
              }>
              {busyKey === 'portal' ? (
                <Loader2 className="animate-spin" />
              ) : (
                <CreditCard />
              )}
              {t('billing.tab.manage')}
            </Button>
          )}
        </div>

        <Separator />

        <div className="flex flex-col gap-4">
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            {t('billing.tab.usage')}
          </p>
          <UsageBar
            label={t('billing.tab.aiFixes')}
            metric={sub.usage.aiFixes}
          />
          <UsageBar
            label={t('billing.tab.projects')}
            metric={sub.usage.projects}
          />
          <UsageBar
            label={t('billing.tab.apiKeys')}
            metric={sub.usage.apiKeys}
          />
        </div>
      </Card>

      <div className="grid items-stretch gap-6 px-1 pt-4 md:grid-cols-3">
        {plans.map((plan) => (
          <PlanCard
            key={plan.tier}
            plan={plan}
            highlighted={plan.tier === current}
            badge={plan.tier === current ? t('billing.currentPlan') : null}
            footer={renderFooter(plan)}
          />
        ))}
      </div>

      <Dialog
        open={pending !== null}
        onOpenChange={(o) => !o && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pending?.kind === 'cancel'
                ? t('billing.manage.cancelDialog.title')
                : pending?.upgrade
                  ? t('billing.manage.changeDialog.upgradeTitle', {
                      tier: pending?.tier,
                    })
                  : t('billing.manage.changeDialog.downgradeTitle', {
                      tier: pending?.tier,
                    })}
            </DialogTitle>
            <DialogDescription>
              {pending?.kind === 'cancel'
                ? t('billing.manage.cancelDialog.desc', {
                    tier: current,
                    date: formatDate(sub.currentPeriodEnd),
                  })
                : pending?.upgrade
                  ? t('billing.manage.changeDialog.upgradeDesc', {
                      tier: pending?.tier,
                    })
                  : t('billing.manage.changeDialog.downgradeDesc', {
                      tier: pending?.tier,
                    })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setPending(null)}>
              {pending?.kind === 'cancel'
                ? t('billing.manage.cancelDialog.keep', { tier: current })
                : t('billing.manage.changeDialog.cancel')}
            </Button>
            <Button
              variant={pending?.kind === 'cancel' ? 'destructive' : 'default'}
              disabled={busy}
              onClick={confirmPending}>
              {busyKey === 'confirm' && <Loader2 className="animate-spin" />}
              {pending?.kind === 'cancel'
                ? t('billing.manage.cancelDialog.confirm')
                : t('billing.manage.changeDialog.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
