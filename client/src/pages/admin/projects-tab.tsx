import { ConfirmDialog } from '@/components/confirm-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { apiErrorMessage } from '@/lib/utils'
import { adminService, type AdminProject } from '@/services/adminService'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import {
  Eye,
  Globe,
  Lock,
  MoreHorizontal,
  Power,
  PowerOff,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { DataTable, type FetchPageParams } from './data-table'
import { ProjectDetailDrawer } from './project-detail-drawer'

type VisibilityFilter = 'all' | 'PUBLIC' | 'PRIVATE'
type EnabledFilter = 'all' | 'enabled' | 'disabled'

export function ProjectsTab() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [toDelete, setToDelete] = useState<AdminProject | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [visibility, setVisibility] = useState<VisibilityFilter>('all')
  const [enabled, setEnabled] = useState<EnabledFilter>('all')

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['admin', 'projects'] })

  const updateProject = useMutation({
    mutationFn: (vars: {
      id: string
      body: { enabled?: boolean; visibility?: 'PUBLIC' | 'PRIVATE' }
    }) => adminService.updateProject(vars.id, vars.body),
    onSuccess: () => {
      toast.success(t('admin.toast.updated'))
      void invalidate()
    },
    onError: (e) =>
      toast.error(apiErrorMessage(e, t('admin.toast.updateFail'))),
  })

  const deleteProject = useMutation({
    mutationFn: (id: string) => adminService.deleteProject(id),
    onSuccess: () => {
      toast.success(t('admin.toast.deleted'))
      void invalidate()
    },
    onError: (e) =>
      toast.error(apiErrorMessage(e, t('admin.toast.deleteFail'))),
  })

  const bulkEnabled = useMutation({
    mutationFn: async (vars: { ids: string[]; enabled: boolean }) => {
      const results = await Promise.allSettled(
        vars.ids.map((id) =>
          adminService.updateProject(id, { enabled: vars.enabled }),
        ),
      )
      return results.filter((r) => r.status === 'rejected').length
    },
    onSuccess: (failed, vars) => {
      if (failed === 0)
        toast.success(t('admin.bulk.done', { count: vars.ids.length }))
      else
        toast.warning(
          t('admin.bulk.partial', { failed, count: vars.ids.length }),
        )
      void invalidate()
    },
  })

  const fetchPage = (p: FetchPageParams) =>
    adminService.listProjects({
      ...p,
      ...(visibility !== 'all' ? { visibility } : {}),
      ...(enabled !== 'all' ? { enabled: enabled === 'enabled' } : {}),
    })

  // NOTE: sortable column ids must match the BE whitelist: createdAt|name.
  const columns: ColumnDef<AdminProject, unknown>[] = [
    {
      id: 'name',
      header: t('admin.cols.name'),
      enableSorting: true,
      cell: ({ row }) => (
        <>
          <p className="truncate font-medium">{row.original.name}</p>
          <p className="text-muted-foreground truncate text-xs">
            {row.original.slug}
          </p>
        </>
      ),
    },
    {
      id: 'owner',
      header: t('admin.cols.owner'),
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.original.owner?.email ?? '—'}
        </span>
      ),
    },
    {
      id: 'visibility',
      header: t('admin.cols.visibility'),
      enableSorting: false,
      cell: ({ row }) => (
        <Badge variant="outline">{row.original.visibility}</Badge>
      ),
    },
    {
      id: 'status',
      header: t('admin.cols.status'),
      enableSorting: false,
      cell: ({ row }) => (
        <Badge variant={row.original.enabled ? 'success' : 'secondary'}>
          {row.original.enabled ? t('admin.enabled') : t('admin.disabled')}
        </Badge>
      ),
    },
    {
      id: 'createdAt',
      header: t('admin.cols.created'),
      enableSorting: true,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {new Date(row.original.createdAt).toLocaleDateString()}
        </span>
      ),
    },
    {
      id: 'actions',
      header: t('admin.cols.actions'),
      enableSorting: false,
      cell: ({ row }) => {
        const p = row.original
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t('admin.rowActions')}>
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => setDetailId(p.id)}>
                <Eye className="size-4" />
                {t('admin.viewDetail')}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={updateProject.isPending}
                onSelect={() =>
                  updateProject.mutate({
                    id: p.id,
                    body: { enabled: !p.enabled },
                  })
                }>
                {p.enabled ? (
                  <PowerOff className="size-4" />
                ) : (
                  <Power className="size-4" />
                )}
                {p.enabled ? t('admin.disable') : t('admin.enable')}
              </DropdownMenuItem>
              {p.visibility === 'PRIVATE' ? (
                <DropdownMenuItem
                  disabled={updateProject.isPending}
                  onSelect={() =>
                    updateProject.mutate({
                      id: p.id,
                      body: { visibility: 'PUBLIC' },
                    })
                  }>
                  <Globe className="size-4" />
                  {t('admin.makePublic')}
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  disabled={updateProject.isPending}
                  onSelect={() =>
                    updateProject.mutate({
                      id: p.id,
                      body: { visibility: 'PRIVATE' },
                    })
                  }>
                  <Lock className="size-4" />
                  {t('admin.makePrivate')}
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                disabled={deleteProject.isPending}
                onSelect={() => setToDelete(p)}>
                <Trash2 className="size-4" />
                {t('common.delete')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )
      },
    },
  ]

  return (
    <>
      <DataTable<AdminProject>
        queryKey={['admin', 'projects', visibility, enabled]}
        columns={columns}
        fetchPage={fetchPage}
        getRowId={(p) => p.id}
        toolbar={
          <>
            <Select
              value={visibility}
              onValueChange={(v) => setVisibility(v as VisibilityFilter)}>
              <SelectTrigger className="w-40" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t('admin.filter.allVisibility')}
                </SelectItem>
                <SelectItem value="PUBLIC">PUBLIC</SelectItem>
                <SelectItem value="PRIVATE">PRIVATE</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={enabled}
              onValueChange={(v) => setEnabled(v as EnabledFilter)}>
              <SelectTrigger className="w-40" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t('admin.filter.allStatus')}
                </SelectItem>
                <SelectItem value="enabled">{t('admin.enabled')}</SelectItem>
                <SelectItem value="disabled">{t('admin.disabled')}</SelectItem>
              </SelectContent>
            </Select>
          </>
        }
        bulkBar={(selected, clear) => (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={bulkEnabled.isPending}
              onClick={() =>
                bulkEnabled.mutate(
                  { ids: selected.map((p) => p.id), enabled: true },
                  { onSuccess: clear },
                )
              }>
              {t('admin.enable')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={bulkEnabled.isPending}
              onClick={() =>
                bulkEnabled.mutate(
                  { ids: selected.map((p) => p.id), enabled: false },
                  { onSuccess: clear },
                )
              }>
              {t('admin.disable')}
            </Button>
          </div>
        )}
      />
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={t('admin.deleteProject.title')}
        description={t('admin.deleteProject.descWithCounts', {
          name: toDelete?.name ?? '',
          pins: toDelete?.pinCount ?? 0,
          versions: toDelete?.versionCount ?? 0,
        })}
        confirmLabel={t('common.delete')}
        onConfirm={() => {
          if (toDelete) deleteProject.mutate(toDelete.id)
        }}
      />
      <ProjectDetailDrawer
        projectId={detailId}
        onOpenChange={(o) => !o && setDetailId(null)}
      />
    </>
  )
}
