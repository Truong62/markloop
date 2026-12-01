import { tokenStore } from '@/axios'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAdminRealtime } from '@/hooks/useAdminRealtime'
import { apiErrorMessage, userInitials } from '@/lib/utils'
import {
  adminService,
  type AdminUser,
  type UserStatus,
} from '@/services/adminService'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { Eye, LogIn, MoreHorizontal, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { DataTable, type FetchPageParams } from './data-table'
import { UserDetailDrawer } from './user-detail-drawer'

const STATUSES: UserStatus[] = ['ACTIVE', 'INACTIVE', 'BLOCKED', 'PENDING']
const STATUS_FILTER_ALL = 'ALL'

const STATUS_VARIANT: Record<
  UserStatus,
  'success' | 'destructive' | 'warning' | 'secondary'
> = {
  ACTIVE: 'success',
  BLOCKED: 'destructive',
  PENDING: 'warning',
  INACTIVE: 'secondary',
}

export function UsersTab() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { onlineUserIds } = useAdminRealtime()
  const [statusFilter, setStatusFilter] = useState<string>(STATUS_FILTER_ALL)
  const [toDelete, setToDelete] = useState<AdminUser | null>(null)
  const [toImpersonate, setToImpersonate] = useState<AdminUser | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })

  const updateUser = useMutation({
    mutationFn: (vars: { id: string; status: UserStatus }) =>
      adminService.updateUser(vars.id, { status: vars.status }),
    onSuccess: () => {
      toast.success(t('admin.toast.updated'))
      void invalidate()
    },
    onError: (e) =>
      toast.error(apiErrorMessage(e, t('admin.toast.updateFail'))),
  })

  const deleteUser = useMutation({
    mutationFn: (id: string) => adminService.deleteUser(id),
    onSuccess: () => {
      toast.success(t('admin.toast.deleted'))
      void invalidate()
    },
    onError: (e) =>
      toast.error(apiErrorMessage(e, t('admin.toast.deleteFail'))),
  })

  const impersonate = useMutation({
    mutationFn: (id: string) => adminService.impersonate(id),
    onSuccess: ({ accessToken }) => {
      tokenStore.set(accessToken)
      window.location.href = '/'
    },
    onError: (e) =>
      toast.error(apiErrorMessage(e, t('admin.toast.updateFail'))),
  })

  const bulkStatus = useMutation({
    mutationFn: async (vars: { ids: string[]; status: UserStatus }) => {
      const results = await Promise.allSettled(
        vars.ids.map((id) =>
          adminService.updateUser(id, { status: vars.status }),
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
    adminService.listUsers({
      ...p,
      status: statusFilter === STATUS_FILTER_ALL ? undefined : statusFilter,
    })

  // NOTE: sortable column ids must match the BE whitelist: createdAt|email|name|status.
  const columns: ColumnDef<AdminUser, unknown>[] = [
    {
      id: 'name',
      header: t('admin.cols.name'),
      enableSorting: true,
      cell: ({ row }) => {
        const u = row.original
        return (
          <div className="flex items-center gap-3">
            <div className="relative">
              <Avatar className="size-8">
                {u.avatar && <AvatarImage src={u.avatar} alt="" />}
                <AvatarFallback>{userInitials(u.name, u.email)}</AvatarFallback>
              </Avatar>
              {onlineUserIds.has(u.id) && (
                <span className="bg-success ring-background absolute right-0 bottom-0 size-2 rounded-full ring-2" />
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate font-medium">{u.name || '—'}</p>
              <p className="text-muted-foreground truncate text-xs">
                {u.email}
              </p>
            </div>
          </div>
        )
      },
    },
    {
      id: 'email',
      header: t('admin.cols.email'),
      enableSorting: true,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {row.original.email}
        </span>
      ),
    },
    {
      id: 'role',
      header: t('admin.cols.role'),
      enableSorting: false,
      cell: ({ row }) => (
        <Badge variant="outline">{row.original.roleName}</Badge>
      ),
    },
    {
      id: 'status',
      header: t('admin.cols.status'),
      enableSorting: true,
      cell: ({ row }) => (
        <Badge variant={STATUS_VARIANT[row.original.status]}>
          {t(`admin.statusLabels.${row.original.status}`)}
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
        const u = row.original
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
              <DropdownMenuItem onSelect={() => setDetailId(u.id)}>
                <Eye className="size-4" />
                {t('admin.viewDetail')}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>{t('admin.setStatus')}</DropdownMenuLabel>
              {STATUSES.map((s) => (
                <DropdownMenuItem
                  key={s}
                  disabled={s === u.status || updateUser.isPending}
                  onSelect={() => updateUser.mutate({ id: u.id, status: s })}>
                  {t(`admin.statusLabels.${s}`)}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={impersonate.isPending}
                onSelect={() => setToImpersonate(u)}>
                <LogIn className="size-4" />
                {t('admin.impersonate')}
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                disabled={deleteUser.isPending}
                onSelect={() => setToDelete(u)}>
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
      <DataTable<AdminUser>
        queryKey={['admin', 'users', statusFilter]}
        columns={columns}
        fetchPage={fetchPage}
        getRowId={(u) => u.id}
        toolbar={
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger size="sm" className="w-[150px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={STATUS_FILTER_ALL}>
                {t('admin.filter.allStatuses')}
              </SelectItem>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`admin.statusLabels.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
        bulkBar={(selected, clear) => (
          <div className="flex items-center gap-2">
            {STATUSES.map((s) => (
              <Button
                key={s}
                variant="outline"
                size="sm"
                disabled={bulkStatus.isPending}
                onClick={() =>
                  bulkStatus.mutate(
                    { ids: selected.map((u) => u.id), status: s },
                    { onSuccess: clear },
                  )
                }>
                {t(`admin.statusLabels.${s}`)}
              </Button>
            ))}
          </div>
        )}
      />
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={t('admin.deleteUser.title')}
        description={t('admin.deleteUser.descCascade', {
          email: toDelete?.email ?? '',
        })}
        confirmLabel={t('common.delete')}
        onConfirm={() => {
          if (toDelete) deleteUser.mutate(toDelete.id)
        }}
      />
      <ConfirmDialog
        open={!!toImpersonate}
        onOpenChange={(o) => !o && setToImpersonate(null)}
        title={t('admin.impersonateConfirm.title')}
        description={t('admin.impersonateConfirm.desc', {
          email: toImpersonate?.email ?? '',
        })}
        confirmLabel={t('admin.impersonate')}
        onConfirm={() => {
          if (toImpersonate) impersonate.mutate(toImpersonate.id)
        }}
      />
      <UserDetailDrawer
        userId={detailId}
        onOpenChange={(o) => !o && setDetailId(null)}
      />
    </>
  )
}
