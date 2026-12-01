import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { avatarColorFor, cn } from '@/lib/utils'

export interface Person {
  id: string
  name: string
}

function initials(name: string) {
  return name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

export function AvatarStack({
  people,
  max = 4,
  size = 'size-7',
}: {
  people: Person[]
  max?: number
  size?: string
}) {
  const shown = people.slice(0, max)
  const extra = people.length - shown.length

  return (
    <div className="flex -space-x-1.5">
      {shown.map((p) => (
        <Tooltip key={p.id}>
          <TooltipTrigger asChild>
            <Avatar className={cn(size, 'ring-background ring-2')}>
              <AvatarFallback
                className="text-[0.65em] font-semibold text-white"
                style={{ backgroundColor: avatarColorFor(p.name) }}>
                {initials(p.name)}
              </AvatarFallback>
            </Avatar>
          </TooltipTrigger>
          <TooltipContent>{p.name}</TooltipContent>
        </Tooltip>
      ))}
      {extra > 0 && (
        <Avatar className={cn(size, 'ring-background ring-2')}>
          <AvatarFallback className="bg-muted text-muted-foreground">
            +{extra}
          </AvatarFallback>
        </Avatar>
      )}
    </div>
  )
}
