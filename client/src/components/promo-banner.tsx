import { Button } from '@/components/ui/button'
import { queryKeys } from '@/lib/query-keys'
import { apiErrorMessage, cn } from '@/lib/utils'
import { billingService } from '@/services/billingService'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Gift, Loader2, Mail } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

export function PromoBanner({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  const { data: promo } = useQuery({
    queryKey: queryKeys.promo(),
    queryFn: () => billingService.getPromo(),
    enabled,
    retry: false,
  })

  const claimPromo = useMutation({
    mutationFn: () => billingService.claimPromo(),
    onSuccess: () => {
      toast.success(t('billing.promo.sent'))
      queryClient.setQueryData(queryKeys.promo(), null)
    },
    onError: (err) =>
      toast.error(apiErrorMessage(err, t('billing.promo.fail'))),
  })

  if (!promo) return null

  const bg = promo.backgroundImage

  return (
    <div
      className={cn(
        'relative flex flex-col items-center gap-4 overflow-hidden rounded-xl border p-5 sm:flex-row sm:justify-between',
        bg
          ? 'min-h-[128px] border-transparent bg-cover bg-center text-white'
          : 'border-primary/30 from-primary/15 via-primary/5 bg-gradient-to-r to-transparent',
      )}
      style={bg ? { backgroundImage: `url(${bg})` } : undefined}>
      {/* Dark scrim so the title/message stay legible over any image. */}
      {bg && (
        <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/55 to-black/25" />
      )}
      <div className="relative flex items-center gap-4">
        <span className="bg-primary text-primary-foreground flex size-11 shrink-0 items-center justify-center rounded-full shadow-sm">
          <Gift className="size-5" />
        </span>
        <div>
          <p className="font-heading text-base font-semibold">{promo.title}</p>
          <p
            className={cn(
              'text-sm',
              bg ? 'text-white/85' : 'text-muted-foreground',
            )}>
            {promo.message}
          </p>
        </div>
      </div>
      <Button
        disabled={claimPromo.isPending}
        onClick={() => claimPromo.mutate()}
        className={cn(
          'relative w-full shrink-0 shadow-sm sm:w-auto',
          bg && 'bg-white text-black hover:bg-white/90',
        )}>
        {claimPromo.isPending ? <Loader2 className="animate-spin" /> : <Mail />}
        {t('billing.promo.cta')}
      </Button>
    </div>
  )
}
