import { EmptyState } from '@/components/empty-state'
import { LoadingState } from '@/components/loading-state'
import { PageHeader } from '@/components/page-header'
import { PageTitle } from '@/components/page-title'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAuth } from '@/contexts/auth-context'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useInfiniteScroll } from '@/hooks/useInfiniteScroll'
import { isOnboardingDone } from '@/lib/onboarding'
import { queryKeys } from '@/lib/query-keys'
import type { ProjectSourceType } from '@/services/projectService'
import { projectService } from '@/services/projectService'
import { workspaceService } from '@/services/workspaceService'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Loader2, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router'
import { CreateProjectDialog } from './create-project-dialog'
import { ProjectCard } from './project-card'

type Filter = 'all' | 'todo' | 'done'
type SortBy = 'recent' | 'name' | 'pins'

const PAGE_SIZE = 24

export default function Projects() {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [sortBy, setSortBy] = useState<SortBy>('recent')
  const [createOpen, setCreateOpen] = useState(false)
  const [createSource, setCreateSource] = useState<ProjectSourceType>('URL')
  const [createKey, setCreateKey] = useState(0)
  const { t } = useTranslation()
  const { user } = useAuth()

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
    queryKey: queryKeys.projects({ q: debouncedQuery, filter, sort: sortBy }),
    queryFn: ({ pageParam }) =>
      projectService.list({
        q: debouncedQuery || undefined,
        filter,
        sort: sortBy,
        page: pageParam,
        limit: PAGE_SIZE,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasMore ? lastPage.meta.page + 1 : undefined,
  })

  const { data: workspacesData } = useQuery({
    queryKey: queryKeys.workspaces('all'),
    queryFn: () => workspaceService.list({ limit: 100 }),
  })
  const workspaces = workspacesData?.data ?? []

  const projects = data?.pages.flatMap((p) => p.data) ?? []
  const total = data?.pages[0]?.meta.total ?? 0

  const sentinelRef = useInfiniteScroll(() => void fetchNextPage(), {
    enabled: hasNextPage && !isFetchingNextPage,
  })

  // First-run redirect: a brand-new user (no completed onboarding) with zero
  // projects lands on the welcome wizard. Gated to the unfiltered, loaded, empty
  // state so it never fires on a search miss — and the local flag prevents any
  // re-trap once they finish or skip. /welcome stays reachable manually.
  const needsOnboarding =
    !!user &&
    !user.onboardingCompletedAt &&
    !isOnboardingDone() &&
    filter === 'all' &&
    !debouncedQuery &&
    !isLoading &&
    !isError &&
    total === 0
  if (needsOnboarding) {
    return <Navigate to="/welcome" replace />
  }

  const openCreate = (source?: ProjectSourceType) => {
    if (source) setCreateSource(source)
    setCreateKey((k) => k + 1)
    setCreateOpen(true)
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 p-6 md:p-10">
      <PageTitle title={t('nav.projects')} />
      <PageHeader
        title={t('projects.title')}
        subtitle={t('projects.subtitle', { count: total })}
        actions={
          <>
            <div className="relative">
              <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('projects.searchPlaceholder')}
                className="w-40 pl-8 sm:w-56"
              />
            </div>
            <Select
              value={filter}
              onValueChange={(v) => setFilter(v as Filter)}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('common.all')}</SelectItem>
                <SelectItem value="todo">
                  {t('projects.filter.todo')}
                </SelectItem>
                <SelectItem value="done">
                  {t('projects.filter.done')}
                </SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={sortBy}
              onValueChange={(v) => setSortBy(v as SortBy)}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="recent">
                  {t('projects.sort.recent')}
                </SelectItem>
                <SelectItem value="name">{t('projects.sort.name')}</SelectItem>
                <SelectItem value="pins">{t('projects.sort.pins')}</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={() => openCreate()}>
              <Plus />
              {t('projects.newProject')}
            </Button>
          </>
        }
      />

      {isLoading ? (
        <LoadingState />
      ) : isError ? (
        <EmptyState
          icon={Search}
          title={t('projects.toast.loadFail')}
          action={
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : projects.length > 0 ? (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <ProjectCard
                key={p.id}
                project={p}
                onChanged={() => void refetch()}
              />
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
          icon={Search}
          title={
            debouncedQuery || filter !== 'all'
              ? t('projects.emptyNoMatch')
              : t('projects.emptyNone')
          }
        />
      )}

      <CreateProjectDialog
        key={createKey}
        open={createOpen}
        onOpenChange={setCreateOpen}
        source={createSource}
        onSourceChange={setCreateSource}
        workspaces={workspaces}
        onCreated={() => void refetch()}
      />
    </div>
  )
}
