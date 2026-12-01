import { AvatarStack } from '@/components/avatar-stack'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { CreateWorkspaceDialog } from '@/components/create-workspace-dialog'
import { EmptyState } from '@/components/empty-state'
import { LoadingState } from '@/components/loading-state'
import { PageHeader } from '@/components/page-header'
import { PageTitle } from '@/components/page-title'
import { PrototypeThumb } from '@/components/prototype-thumb'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { WorkspaceShareDialog } from '@/components/workspace-share-dialog'
import { useAuth } from '@/contexts/auth-context'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useInfiniteScroll } from '@/hooks/useInfiniteScroll'
import { queryKeys } from '@/lib/query-keys'
import {
  apiErrorMessage,
  hueFromId,
  projectGradient,
  timeAgo,
} from '@/lib/utils'
import { workspaceService, type Workspace } from '@/services/workspaceService'
import { useInfiniteQuery } from '@tanstack/react-query'
import {
  Building2,
  FolderKanban,
  Loader2,
  MoreHorizontal,
  Plus,
  Search,
  Share2,
  Trash2,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'

const PAGE_SIZE = 24

export default function Workspaces() {
  const [query, setQuery] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [createKey, setCreateKey] = useState(0)
  const { t } = useTranslation()

  const debouncedQuery = useDebouncedValue(query.trim(), 300)

  const {
    data,
    isLoading,
    isError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch,
  } = useInfiniteQuery({
    queryKey: queryKeys.workspaces({ q: debouncedQuery }),
    queryFn: ({ pageParam }) =>
      workspaceService.list({
        q: debouncedQuery || undefined,
        page: pageParam,
        limit: PAGE_SIZE,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasMore ? lastPage.meta.page + 1 : undefined,
  })

  const workspaces = data?.pages.flatMap((p) => p.data) ?? []
  const total = data?.pages[0]?.meta.total ?? 0
  const reload = () => void refetch()

  const sentinelRef = useInfiniteScroll(() => void fetchNextPage(), {
    enabled: hasNextPage && !isFetchingNextPage,
  })

  const openCreate = () => {
    setCreateKey((k) => k + 1)
    setCreateOpen(true)
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 p-6 md:p-10">
      <PageTitle title={t('nav.workspaces')} />
      <PageHeader
        title={t('workspaces.title')}
        subtitle={t('workspaces.subtitle', { count: total })}
        actions={
          <>
            <div className="relative">
              <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('workspaces.searchPlaceholder')}
                className="w-40 pl-8 sm:w-56"
              />
            </div>
            <Button onClick={openCreate}>
              <Plus />
              {t('workspaces.newWorkspace')}
            </Button>
          </>
        }
      />

      {isLoading ? (
        <LoadingState />
      ) : isError ? (
        <EmptyState
          icon={Building2}
          title={t('workspaces.toast.loadFail')}
          action={
            <Button variant="outline" size="sm" onClick={reload}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : workspaces.length > 0 ? (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {workspaces.map((w) => (
              <WorkspaceCard key={w.id} workspace={w} onChanged={reload} />
            ))}
          </section>
          <div ref={sentinelRef} className="h-px" />
          {isFetchingNextPage && (
            <div className="flex justify-center py-2">
              <Loader2 className="text-muted-foreground size-5 animate-spin" />
            </div>
          )}
        </>
      ) : (
        <EmptyState
          icon={Building2}
          title={
            debouncedQuery
              ? t('workspaces.emptyNoMatch')
              : t('workspaces.emptyNone')
          }
        />
      )}

      <CreateWorkspaceDialog
        key={createKey}
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={reload}
      />
    </div>
  )
}

function WorkspaceCard({
  workspace: w,
  onChanged,
}: {
  workspace: Workspace
  onChanged: () => void | Promise<void>
}) {
  const { t } = useTranslation()
  const people = w.members.map((m) => ({ id: m.userId, name: m.user.name }))

  return (
    <Card className="group hover:ring-primary/30 gap-0 overflow-hidden p-0 transition-all hover:shadow-md">
      <Link
        to={`/workspaces/${w.id}`}
        className="bg-muted/40 block aspect-[2/1] w-full overflow-hidden border-b">
        {!w.projects || w.projects.length === 0 ? (
          <div
            className="flex h-full w-full items-center justify-center"
            style={{ background: projectGradient(hueFromId(w.id)) }}>
            <Building2 className="text-foreground/40 size-8" />
          </div>
        ) : (
          <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-px">
            {[0, 1, 2, 3].map((i) => {
              const proj = w.projects?.[i]
              if (!proj) return <div key={i} className="bg-muted/30" />
              return (
                <div
                  key={i}
                  title={proj.name}
                  className="group/cell relative overflow-hidden"
                  style={{ background: projectGradient(hueFromId(proj.id)) }}>
                  <PrototypeThumb projectId={proj.id} />

                  <div className="bg-foreground/60 pointer-events-none absolute inset-0 flex items-center justify-center p-1 opacity-0 transition-opacity duration-150 group-hover/cell:opacity-100">
                    <span className="text-background truncate text-[10px] font-medium">
                      {proj.name}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Link>

      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <Link to={`/workspaces/${w.id}`} className="min-w-0 hover:underline">
            <p className="truncate text-sm font-medium">{w.name}</p>
            <p className="text-muted-foreground truncate font-mono text-xs">
              /{w.slug}
            </p>
          </Link>
          <WorkspaceActions workspace={w} onChanged={onChanged} />
        </div>

        <div className="flex items-center justify-between">
          <AvatarStack people={people} />
          <div className="text-muted-foreground flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1">
              <Users className="size-3.5" />
              <span className="text-foreground font-medium">
                {w.members.length}
              </span>
            </span>
            <span className="flex items-center gap-1">
              <FolderKanban className="size-3.5" />
              <span className="text-foreground font-medium">
                {w.projectCount}
              </span>
            </span>
          </div>
        </div>

        <div className="border-t pt-2.5">
          <span className="text-muted-foreground text-[11px]">
            {t('projects.updated', { time: timeAgo(w.updatedAt) })}
          </span>
        </div>
      </div>
    </Card>
  )
}

function WorkspaceActions({
  workspace: w,
  onChanged,
}: {
  workspace: Workspace
  onChanged: () => void | Promise<void>
}) {
  const { user } = useAuth()
  const { t } = useTranslation()
  const isOwner = user?.id === w.ownerId
  const [shareOpen, setShareOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const onDelete = async () => {
    try {
      await workspaceService.remove(w.id)
      toast.success(t('workspaces.toast.deleted'))
      await onChanged()
    } catch (err) {
      toast.error(apiErrorMessage(err, t('workspaces.toast.deleteFail')))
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
          <Link to={`/workspaces/${w.id}`}>
            {t('workspaces.openWorkspace')}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault()
            setShareOpen(true)
          }}>
          <Share2 />
          {t('workspaces.shareWorkspace')}
        </DropdownMenuItem>
        {isOwner && (
          <DropdownMenuItem
            variant="destructive"
            onSelect={(e) => {
              e.preventDefault()
              setConfirmDelete(true)
            }}>
            <Trash2 />
            {t('workspaces.deleteWorkspace')}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t('workspaces.deleteWorkspace')}
        description={t('common.confirmDeleteDesc', { name: w.name })}
        onConfirm={onDelete}
      />

      <WorkspaceShareDialog
        workspace={w}
        isOwner={isOwner}
        open={shareOpen}
        onOpenChange={setShareOpen}
        onChanged={onChanged}
      />
    </DropdownMenu>
  )
}
