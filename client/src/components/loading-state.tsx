import { cn } from '@/lib/utils'
import { Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function LoadingState({
  text,
  className,
}: {
  text?: string
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <div
      className={cn(
        'text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm',
        className,
      )}>
      <Loader2 className="size-4 animate-spin" />
      {text ?? t('common.loading')}
    </div>
  )
}
