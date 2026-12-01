import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { UserAvatar } from '@/components/user-avatar'
import type { User } from '@/services/authService'
import type { Project } from '@/services/projectService'
import type { PresenceUser } from '@/services/realtimeEvents'
import { ArrowLeft, LogIn, LogOut, PanelsTopLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { DEVICES, type Device } from './constants'
import { useAgentOnline } from './use-agent-online'

export function PreviewHeader({
  project,
  pinCount,
  others,
  agentSeenAt,
  user,
  device,
  onDeviceChange,
  onLogin,
  onLogout,
}: {
  project: Project
  pinCount: number
  others: PresenceUser[]
  agentSeenAt: string | null
  user: User | null
  device: Device
  onDeviceChange: (d: Device) => void
  onLogin: () => void
  onLogout: () => void
}) {
  const { t } = useTranslation()
  const viewers = user ? others.filter((o) => o.userId !== user.id) : others
  const agentOnline = useAgentOnline(agentSeenAt)

  return (
    <header className="bg-background flex items-center justify-between gap-3 border-b px-4 py-2">
      <div className="flex min-w-0 items-center gap-2">
        {/* Authenticated reviewers get a quiet way back to their projects. Guests
            have no app to return to, so this stays hidden for them. */}
        {user && (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex">
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:text-foreground -ml-2 shrink-0 gap-1.5 px-2">
                    <Link to="/" aria-label={t('publicPreview.backToProjects')}>
                      <ArrowLeft />
                      <span className="hidden sm:inline">
                        {t('projectDetail.backToProjects')}
                      </span>
                    </Link>
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {t('publicPreview.backToProjects')}
              </TooltipContent>
            </Tooltip>
            <span aria-hidden className="bg-border h-5 w-px shrink-0" />
          </>
        )}
        <div className="bg-primary text-primary-foreground flex size-6 items-center justify-center rounded-md">
          <PanelsTopLeft className="size-3.5" />
        </div>
        <span className="truncate text-sm font-medium">{project.name}</span>

        <Badge variant="outline" className="hidden font-mono sm:inline-flex">
          /{project.slug}
        </Badge>
        <Badge
          variant={project.visibility === 'PUBLIC' ? 'success' : 'secondary'}
          className="hidden sm:inline-flex">
          {project.visibility === 'PUBLIC'
            ? t('visibility.public')
            : t('visibility.private')}
        </Badge>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <ToggleGroup
          type="single"
          value={device}
          className="hidden sm:flex"
          onValueChange={(v) => v && onDeviceChange(v as Device)}>
          {DEVICES.map((d) => (
            <Tooltip key={d.value}>
              <TooltipTrigger asChild>
                <span className="inline-flex">
                  <ToggleGroupItem value={d.value} aria-label={t(d.label)}>
                    <d.icon />
                  </ToggleGroupItem>
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {t(d.label)}
                {d.width ? ` · ${d.width}px` : ''}
              </TooltipContent>
            </Tooltip>
          ))}
        </ToggleGroup>
        <span className="text-muted-foreground hidden text-xs sm:inline">
          {t('publicPreview.feedbackCount', { count: pinCount })}
        </span>
        {agentOnline && (
          <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <span className="relative flex size-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
            </span>
            {t('publicPreview.agentOnline')}
          </span>
        )}
        {viewers.length > 0 && (
          <div className="flex items-center -space-x-2">
            {viewers.slice(0, 5).map((o) => (
              <Tooltip key={o.clientId}>
                <TooltipTrigger asChild>
                  <span className="ring-background inline-flex rounded-full ring-2">
                    <UserAvatar
                      name={o.name || t('projectDetail.guest')}
                      className="size-7"
                    />
                  </span>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  {o.name || t('projectDetail.guest')}
                </TooltipContent>
              </Tooltip>
            ))}
            {viewers.length > 5 && (
              <span className="bg-muted text-muted-foreground ring-background flex size-7 items-center justify-center rounded-full text-[10px] font-medium ring-2">
                +{viewers.length - 5}
              </span>
            )}
          </div>
        )}
        {user ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="focus-visible:ring-ring rounded-full focus-visible:ring-2 focus-visible:outline-none">
                <UserAvatar name={user.name} className="size-7" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8} className="w-56">
              <DropdownMenuLabel className="p-0 font-normal">
                <div className="flex items-center gap-2 px-1.5 py-1.5">
                  <UserAvatar name={user.name} className="size-8" />
                  <div className="min-w-0 flex-1 leading-tight">
                    <p className="text-foreground truncate text-sm font-medium">
                      {user.name}
                    </p>
                    <p className="text-muted-foreground truncate text-[11px]">
                      {user.email}
                    </p>
                  </div>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={onLogout}>
                <LogOut />
                {t('user.logout')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Button size="sm" onClick={onLogin}>
            <LogIn />
            {t('publicPreview.loginToFeedback')}
          </Button>
        )}
      </div>
    </header>
  )
}
