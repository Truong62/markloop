import { UserAvatar } from '@/components/user-avatar'
import { cn } from '@/lib/utils'

interface PillMember {
  id: string
  name: string
  avatar?: string | null
}

export function MemberPill({
  members,
  max = 3,
  onlineIds,
  onClick,
}: {
  members: PillMember[]
  max?: number
  onlineIds?: Set<string>
  onClick?: () => void
}) {
  const ordered = onlineIds?.size
    ? [...members].sort(
        (a, b) => Number(onlineIds.has(b.id)) - Number(onlineIds.has(a.id)),
      )
    : members
  const shown = ordered.slice(0, max)
  return (
    <button
      type="button"
      onClick={onClick}
      className="bg-card hover:bg-accent inline-flex items-center gap-2 rounded-full border py-1 pr-2.5 pl-1 text-sm shadow-sm transition-colors">
      <span className="flex -space-x-2">
        {shown.map((m) => (
          <UserAvatar
            key={m.id}
            name={m.name}
            src={m.avatar}
            className={cn(
              'ring-card size-6 ring-2',
              onlineIds?.has(m.id) && 'outline-2 outline-green-500/70',
            )}
          />
        ))}
      </span>
      <span className="text-muted-foreground text-xs font-medium tabular-nums">
        {members.length}
      </span>
    </button>
  )
}
