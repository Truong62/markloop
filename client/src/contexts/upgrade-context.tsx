import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { quotaErrorFrom, type QuotaError } from '@/services/billingService'
import { Sparkles } from 'lucide-react'
import { createContext, useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

interface UpgradeContextType {
  // Returns true if err is a quota/feature 402 and the dialog was shown; false otherwise (caller handles it).
  handleQuotaError: (err: unknown) => boolean
  showUpgrade: (quota: QuotaError) => void
}

const UpgradeContext = createContext<UpgradeContextType | null>(null)

export function UpgradeProvider({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [quota, setQuota] = useState<QuotaError | null>(null)

  const showUpgrade = (q: QuotaError) => setQuota(q)
  const handleQuotaError = (err: unknown): boolean => {
    const q = quotaErrorFrom(err)
    if (q) {
      setQuota(q)
      return true
    }
    return false
  }

  const metricLabel = quota
    ? t(`billing.metric.${quota.metric}`, { defaultValue: quota.metric })
    : ''

  const description =
    quota?.code === 'FEATURE_LOCKED'
      ? t('billing.upgradeDialog.lockedDesc', {
          tier: quota.requiredTier ?? 'Pro',
        })
      : t('billing.upgradeDialog.quotaDesc', {
          metric: metricLabel,
          used: quota?.used ?? 0,
          limit: quota?.limit ?? 0,
        })

  return (
    <UpgradeContext.Provider value={{ handleQuotaError, showUpgrade }}>
      {children}
      <Dialog
        open={quota !== null}
        onOpenChange={(open) => !open && setQuota(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="text-primary size-5" />
              {t('billing.upgradeDialog.title')}
            </DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setQuota(null)}>
              {t('billing.upgradeDialog.later')}
            </Button>
            <Button
              onClick={() => {
                setQuota(null)
                navigate('/pricing')
              }}>
              {t('billing.upgradeDialog.cta')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </UpgradeContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useUpgrade() {
  const ctx = useContext(UpgradeContext)
  if (!ctx) throw new Error('useUpgrade must be used within an UpgradeProvider')
  return ctx
}
