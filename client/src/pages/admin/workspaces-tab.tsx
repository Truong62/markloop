import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { apiErrorMessage } from '@/lib/utils'
import { adminService, type AdminWorkspace } from '@/services/adminService'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { MoreHorizontal, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { DataTable, type FetchPageParams } from './data-table'

export function WorkspacesTab() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [toDelete, setToDelete] = useState<AdminWorkspace | null>(null)

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['admin', 'workspaces'] })

  const deleteWorkspace = useMutation({
    mutationFn: (id: string) => adminService.deleteWorkspace(id),
    onSuccess: () => {
      toast.success(t('admin.toast.deleted'))
      void invalidate()
    },
    onError: (e) =>
      toast.error(apiErrorMessage(e, t('admin.toast.deleteFail'))),
  })

  const fetchPage = (p: FetchPageParams) => adminService.listWorkspaces(p)

  // NOTE: sortable column ids must match the BE whitelist: createdAt|name.
  const columns: ColumnDef<AdminWorkspace, unknown>[] = [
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
          {row.original.owner.email}
        </span>
      ),
    },
    {
      id: 'members',
      header: t('admin.cols.members'),
      enableSorting: false,
      cell: ({ row }) => (
        <span className="tabular-nums">{row.original.memberCount}</span>
      ),
    },
    {
      id: 'projects',
      header: t('admin.cols.projects'),
      enableSorting: false,
      cell: ({ row }) => (
        <span className="tabular-nums">{row.original.projectCount}</span>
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
      cell: ({ row }) => (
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
            <DropdownMenuItem
              variant="destructive"
              disabled={deleteWorkspace.isPending}
              onSelect={() => setToDelete(row.original)}>
              <Trash2 className="size-4" />
              {t('common.delete')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ]

  return (
    <>
      <DataTable<AdminWorkspace>
        queryKey={['admin', 'workspaces']}
        columns={columns}
        fetchPage={fetchPage}
        getRowId={(w) => w.id}
      />
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={t('admin.deleteWorkspace.title')}
        description={t('admin.deleteWorkspace.descWithCounts', {
          name: toDelete?.name ?? '',
          members: toDelete?.memberCount ?? 0,
          projects: toDelete?.projectCount ?? 0,
        })}
        confirmLabel={t('common.delete')}
        onConfirm={() => {
          if (toDelete) deleteWorkspace.mutate(toDelete.id)
        }}
      />
    </>
  )
}
