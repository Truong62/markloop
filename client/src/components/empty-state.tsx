import { cn } from '@/lib/utils'
import type { ReactNode } from 'react'

export function EmptyState({
  icon: Icon,
  illustration,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ElementType
  illustration?: ReactNode
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'text-muted-foreground flex flex-col items-center gap-2 py-16 text-center text-sm',
        className,
      )}>
      {illustration ? (
        <div className="text-muted-foreground/70 mb-1">{illustration}</div>
      ) : (
        Icon && <Icon className="size-8 opacity-40" />
      )}
      <span className="text-foreground font-medium">{title}</span>
      {description && <span className="max-w-sm text-xs">{description}</span>}
      {action && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          {action}
        </div>
      )}
    </div>
  )
}
