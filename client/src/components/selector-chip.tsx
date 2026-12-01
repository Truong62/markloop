import { cn } from '@/lib/utils'
import { Crosshair, Link2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface SelectorChipProps {
  selector: string
  variant?: 'inline' | 'boxed'
  onLocate?: () => void
  className?: string
}

export function SelectorChip({
  selector,
  variant = 'inline',
  onLocate,
  className,
}: SelectorChipProps) {
  const { t } = useTranslation()
  const base = cn(
    'text-muted-foreground flex items-center gap-1 font-mono text-[11px]',
    variant === 'boxed' &&
      'bg-muted/60 min-w-0 max-w-full rounded-md px-2 py-1',
    className,
  )

  if (onLocate) {
    return (
      <button
        type="button"
        onClick={onLocate}
        title={t('publicPreview.locateElement')}
        className={cn(
          base,
          'hover:bg-muted hover:text-foreground cursor-pointer transition-colors',
        )}>
        <Crosshair className="size-3 shrink-0" />
        <span className="truncate">{selector}</span>
      </button>
    )
  }

  return (
    <span className={base}>
      <Link2 className="size-3 shrink-0" />
      <span className="truncate">{selector}</span>
    </span>
  )
}
