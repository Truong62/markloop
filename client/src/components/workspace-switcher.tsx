import { CreateWorkspaceDialog } from '@/components/create-workspace-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { avatarColorFor, cn } from '@/lib/utils'
import { Check, ChevronDown, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

interface SwitchTarget {
  id: string
  name: string
}

function WsSquare({ name, className }: { name: string; className?: string }) {
  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center rounded-lg font-semibold text-white select-none',
        className,
      )}
      style={{ backgroundColor: avatarColorFor(name) }}
      aria-hidden>
      {(name || '?').trim().charAt(0).toUpperCase()}
    </span>
  )
}

export function WorkspaceSwitcher({
  current,
  workspaces,
  onCreated,
  size = 'sm',
}: {
  current: SwitchTarget
  workspaces: SwitchTarget[]
  onCreated?: () => void | Promise<void>
  size?: 'sm' | 'lg'
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [createOpen, setCreateOpen] = useState(false)
  const lg = size === 'lg'

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="hover:bg-accent flex min-w-0 items-center gap-2 rounded-lg px-1.5 py-1 transition-colors">
            <WsSquare
              name={current.name}
              className={lg ? 'size-9 text-base' : 'size-7 text-sm'}
            />
            <span
              className={cn(
                'truncate font-semibold',
                lg ? 'font-heading text-xl tracking-tight' : 'text-sm',
              )}>
              {current.name}
            </span>
            <ChevronDown className="text-muted-foreground size-4 shrink-0" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>
            {t('workspaceDetail.switchWorkspace')}
          </DropdownMenuLabel>
          {workspaces.map((w) => (
            <DropdownMenuItem
              key={w.id}
              className="gap-2.5 py-2"
              onClick={() => navigate(`/workspaces/${w.id}`)}>
              <WsSquare name={w.name} className="size-6 text-xs" />
              <span className="min-w-0 flex-1 truncate">{w.name}</span>
              {w.id === current.id && <Check className="size-4 shrink-0" />}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-muted-foreground gap-2.5 py-2"
            onSelect={(e) => {
              e.preventDefault()
              setCreateOpen(true)
            }}>
            <span className="grid size-6 place-items-center rounded-lg border border-dashed">
              <Plus className="size-3.5" />
            </span>
            {t('workspaceDetail.newWorkspace')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <CreateWorkspaceDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={onCreated}
      />
    </>
  )
}
