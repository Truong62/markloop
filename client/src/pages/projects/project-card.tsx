import { AvatarStack } from '@/components/avatar-stack'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PrototypeThumb } from '@/components/prototype-thumb'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import {
  apiErrorMessage,
  cn,
  hueFromId,
  projectGradient,
  timeAgo,
} from '@/lib/utils'
import {
  projectService,
  type Project,
  type ProjectSourceType,
} from '@/services/projectService'
import {
  Code2,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Lock,
  MoreHorizontal,
  Pencil,
  Power,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'

const SOURCE_ICON: Record<ProjectSourceType, React.ElementType> = {
  URL: Globe,
  HTML: Code2,
  AI: Sparkles,
}

export function ProjectCard({
  project: p,
  onChanged,
}: {
  project: Project
  onChanged: () => void | Promise<void>
}) {
  const { t } = useTranslation()
  const SourceIcon = SOURCE_ICON[p.sourceType]
  const collaborators = p.owner ? [{ id: p.owner.id, name: p.owner.name }] : []

  return (
    <Card className="group hover:ring-primary/30 gap-0 overflow-hidden p-0 transition-all hover:-translate-y-0.5 hover:shadow-md">
      <Link
        to={`/projects/${p.slug}`}
        className="relative block h-32 w-full overflow-hidden border-b"
        style={{ background: projectGradient(hueFromId(p.id)) }}>
        <ProjectThumbnail project={p} />
        <Badge
          variant="outline"
          className="bg-background/80 absolute top-2.5 left-2.5 backdrop-blur-sm">
          <SourceIcon />
          {t(`source.${p.sourceType.toLowerCase()}`)}
        </Badge>
        <Badge
          variant={p.visibility === 'PUBLIC' ? 'success' : 'secondary'}
          className="bg-background/80 absolute top-2.5 right-2.5 backdrop-blur-sm">
          {p.visibility === 'PUBLIC' ? <Unlock /> : <Lock />}
          {p.visibility === 'PUBLIC'
            ? t('visibility.public')
            : t('visibility.private')}
        </Badge>
      </Link>

      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <Link to={`/projects/${p.slug}`} className="min-w-0 hover:underline">
            <p className="truncate text-sm font-medium">{p.name}</p>
            <p className="text-muted-foreground truncate font-mono text-xs">
              /{p.slug}
            </p>
          </Link>
          <div className="flex shrink-0 items-center gap-1">
            {p.workspace && (
              <Badge variant="brand" className="max-w-28 truncate">
                {p.workspace.name}
              </Badge>
            )}
            <ProjectActions project={p} onChanged={onChanged} />
          </div>
        </div>

        {(() => {
          const s = p.stats ?? { open: 0, total: 0, auto: 0, decide: 0 }
          const empty = !s.total
          const done = s.open === 0 && s.total > 0
          return (
            <div className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-[11px]">
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  empty
                    ? 'bg-muted-foreground/40'
                    : done
                      ? 'bg-emerald-500'
                      : 'bg-amber-500',
                )}
              />
              {empty ? (
                <span>{t('projects.stat.none')}</span>
              ) : (
                <>
                  <span
                    className={cn(
                      'font-medium',
                      s.open > 0 && 'text-foreground',
                    )}>
                    {s.open}
                  </span>
                  <span>{t('projects.stat.unapplied')}</span>
                  <span className="opacity-40">·</span>
                  <span>
                    {s.total} {t('projects.stat.pin')}
                  </span>
                  {s.auto > 0 && (
                    <>
                      <span className="opacity-40">·</span>
                      <span>
                        {s.auto} {t('projects.stat.autofix')}
                      </span>
                    </>
                  )}
                  {s.decide > 0 && (
                    <>
                      <span className="opacity-40">·</span>
                      <span className="text-primary">
                        {s.decide} {t('projects.stat.decide')}
                      </span>
                    </>
                  )}
                </>
              )}
            </div>
          )
        })()}

        <div className="flex items-center justify-between">
          <AvatarStack people={collaborators} />
          <span className="text-muted-foreground text-[11px]">
            {t('projects.updated', { time: timeAgo(p.updatedAt) })}
          </span>
        </div>
      </div>
    </Card>
  )
}

function ProjectThumbnail({ project: p }: { project: Project }) {
  const [failed, setFailed] = useState(false)

  if (!p.thumbnail || failed) {
    return p.prototypeUrl ? (
      <PrototypeThumb projectId={p.id} />
    ) : (
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="bg-background/70 h-16 w-28 rounded-md border shadow-sm backdrop-blur-sm" />
      </div>
    )
  }

  return (
    <img
      src={p.thumbnail}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="absolute inset-0 h-full w-full object-cover object-top"
    />
  )
}

function ProjectActions({
  project: p,
  onChanged,
}: {
  project: Project
  onChanged: () => void | Promise<void>
}) {
  const { t } = useTranslation()
  const [renameOpen, setRenameOpen] = useState(false)
  const [renameName, setRenameName] = useState(p.name)
  const [savingRename, setSavingRename] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const onCopyLink = async () => {
    // Clipboard is unavailable in insecure contexts / can be denied — fail with feedback.
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/p/${p.slug}`,
      )
      toast.success(t('projects.toast.copied'))
    } catch {
      toast.error(t('projects.toast.copyFail'))
    }
  }

  const onToggleWidget = async () => {
    try {
      await projectService.update(p.id, { enabled: !p.enabled })
      toast.success(
        p.enabled
          ? t('projects.toast.widgetOff')
          : t('projects.toast.widgetOn'),
      )
      await onChanged()
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.toast.updateFail')))
    }
  }

  const onRename = async () => {
    if (savingRename) return
    const name = renameName.trim()
    if (!name) return
    setSavingRename(true)
    try {
      await projectService.update(p.id, { name })
      toast.success(t('projects.toast.renamed'))
      setRenameOpen(false)
      await onChanged()
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.toast.renameFail')))
    } finally {
      setSavingRename(false)
    }
  }

  const onDelete = async () => {
    try {
      await projectService.remove(p.id)
      toast.success(t('projects.toast.deleted'))
      await onChanged()
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.toast.deleteFail')))
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem asChild>
          <Link to={`/p/${p.slug}`} target="_blank" rel="noreferrer">
            <ExternalLink />
            {t('projects.openPrototype')}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void onCopyLink()}>
          <Copy />
          {t('projects.copyLink')}
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault()
            setRenameName(p.name)
            setRenameOpen(true)
          }}>
          <Pencil />
          {t('projects.rename')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void onToggleWidget()}>
          <Power />
          {p.enabled ? t('projects.widgetOff') : t('projects.widgetOn')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onSelect={(e) => {
            e.preventDefault()
            setConfirmDelete(true)
          }}>
          <Trash2 />
          {t('projects.deleteProject')}
        </DropdownMenuItem>
      </DropdownMenuContent>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t('projects.deleteProject')}
        description={t('common.confirmDeleteDesc', { name: p.name })}
        onConfirm={onDelete}
      />

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('projects.renameTitle')}</DialogTitle>
          </DialogHeader>
          <Input
            autoFocus
            value={renameName}
            onChange={(e) => setRenameName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void onRename()
            }}
            placeholder={t('projects.dialog.name')}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={() => void onRename()} disabled={savingRename}>
              {savingRename && <Loader2 className="animate-spin" />}
              {t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DropdownMenu>
  )
}
