import { cn } from '@/lib/utils'
import { Check } from 'lucide-react'

export function VisibilityCard({
  active,
  disabled,
  icon: Icon,
  title,
  desc,
  onClick,
}: {
  active: boolean
  disabled?: boolean
  icon: React.ElementType
  title: string
  desc: string
  onClick?: () => void
}) {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex flex-col gap-1.5 rounded-lg border p-3 text-left transition-colors',
        active ? 'border-primary bg-brand-muted' : 'hover:bg-muted',
        disabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer',
      )}>
      <div className="flex items-center justify-between">
        <Icon className="size-4" />
        {active && <Check className="text-primary size-4" />}
      </div>
      <p className="text-sm font-medium">{title}</p>
      <p className="text-muted-foreground text-xs">{desc}</p>
    </button>
  )
}
