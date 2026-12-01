import { ConfirmDialog } from '@/components/confirm-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { UserAvatar } from '@/components/user-avatar'
import { apiErrorMessage } from '@/lib/utils'
import {
  adminService,
  type AdminFeatureRequest,
  type FeatureRequestStatus,
} from '@/services/adminService'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import {
  EyeOff,
  Loader2,
  MoreHorizontal,
  Plus,
  Send,
  SquarePen,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { DataTable, type FetchPageParams } from './data-table'

const STATUSES: FeatureRequestStatus[] = [
  'OPEN',
  'PLANNED',
  'IN_PROGRESS',
  'DONE',
  'DECLINED',
]

const STATUS_VARIANT: Record<
  FeatureRequestStatus,
  'secondary' | 'warning' | 'default' | 'success' | 'destructive'
> = {
  OPEN: 'secondary',
  PLANNED: 'warning',
  IN_PROGRESS: 'default',
  DONE: 'success',
  DECLINED: 'destructive',
}

const ALL = 'ALL'

function FeatureRequestFormDialog({
  target,
  onClose,
  onSaved,
}: {
  target: AdminFeatureRequest | null
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation()
  const [title, setTitle] = useState(target?.title ?? '')
  const [description, setDescription] = useState(target?.description ?? '')
  const [status, setStatus] = useState<FeatureRequestStatus>(
    target?.status ?? 'OPEN',
  )
  const [isPublished, setIsPublished] = useState(target?.isPublished ?? false)

  const save = useMutation({
    mutationFn: () => {
      const body = {
        title: title.trim(),
        description: description.trim(),
        status,
        isPublished,
      }
      return target
        ? adminService.updateFeatureRequest(target.id, body)
        : adminService.createFeatureRequest(body)
    },
    onSuccess: () => {
      toast.success(t('admin.toast.updated'))
      onSaved()
    },
    onError: (e) => toast.error(apiErrorMessage(e, t('admin.toast.updateFail'))),
  })

  const canSave =
    title.trim().length > 0 && description.trim().length > 0 && !save.isPending

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {target
              ? t('admin.featureRequests.editTitle')
              : t('admin.featureRequests.new')}
          </DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="fr-title">
              {t('admin.featureRequests.titleLabel')}
            </Label>
            <Input
              id="fr-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="fr-desc">
              {t('admin.featureRequests.descLabel')}
            </Label>
            <Textarea
              id="fr-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="min-h-28 resize-none"
            />
          </div>
          <div className="grid gap-1.5">
            <Label>{t('admin.featureRequests.statusLabel')}</Label>
            <Select
              value={status}
              onValueChange={(v) => setStatus(v as FeatureRequestStatus)}>
              <SelectTrigger size="sm" className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(`featureRequest.status.${s}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="flex w-fit items-center gap-2 text-sm">
            <Checkbox
              checked={isPublished}
              onCheckedChange={(c) => setIsPublished(c === true)}
            />
            {t('admin.featureRequests.publishedLabel')}
          </label>
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button disabled={!canSave} onClick={() => save.mutate()}>
            {save.isPending && <Loader2 className="animate-spin" />}
            {t('common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function FeatureRequestsTab() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState<string>(ALL)
  const [publishedFilter, setPublishedFilter] = useState<string>(ALL)
  const [toDelete, setToDelete] = useState<AdminFeatureRequest | null>(null)
  const [formTarget, setFormTarget] = useState<AdminFeatureRequest | 'new' | null>(
    null,
  )

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['admin', 'feature-requests'] })

  const publish = useMutation({
    mutationFn: (vars: { id: string; isPublished: boolean }) =>
      adminService.updateFeatureRequest(vars.id, {
        isPublished: vars.isPublished,
      }),
    onSuccess: () => {
      toast.success(t('admin.toast.updated'))
      void invalidate()
    },
    onError: (e) => toast.error(apiErrorMessage(e, t('admin.toast.updateFail'))),
  })

  const remove = useMutation({
    mutationFn: (id: string) => adminService.deleteFeatureRequest(id),
    onSuccess: () => {
      toast.success(t('admin.toast.deleted'))
      void invalidate()
    },
    onError: (e) => toast.error(apiErrorMessage(e, t('admin.toast.deleteFail'))),
  })

  const fetchPage = (p: FetchPageParams) =>
    adminService.listFeatureRequests({
      ...p,
      status: statusFilter === ALL ? undefined : statusFilter,
      published: publishedFilter === ALL ? undefined : publishedFilter,
    })

  const columns: ColumnDef<AdminFeatureRequest, unknown>[] = [
    {
      id: 'title',
      header: t('admin.featureRequests.colTitle'),
      enableSorting: false,
      cell: ({ row }) => (
        <div className="min-w-0 max-w-sm">
          <p className="truncate font-medium">{row.original.title}</p>
          <p className="text-muted-foreground line-clamp-1 text-xs">
            {row.original.description}
          </p>
        </div>
      ),
    },
    {
      id: 'author',
      header: t('admin.featureRequests.colAuthor'),
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <UserAvatar
            name={row.original.author.name}
            src={row.original.author.avatar}
            className="size-6"
          />
          <span className="truncate text-sm">{row.original.author.name}</span>
        </div>
      ),
    },
    {
      id: 'votes',
      header: t('admin.featureRequests.colVotes'),
      enableSorting: true,
      cell: ({ row }) => (
        <span className="tabular-nums">{row.original.voteCount}</span>
      ),
    },
    {
      id: 'comments',
      header: t('admin.featureRequests.colComments'),
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground tabular-nums">
          {row.original.commentCount}
        </span>
      ),
    },
    {
      id: 'status',
      header: t('admin.cols.status'),
      enableSorting: true,
      cell: ({ row }) => (
        <Badge variant={STATUS_VARIANT[row.original.status]}>
          {t(`featureRequest.status.${row.original.status}`)}
        </Badge>
      ),
    },
    {
      id: 'published',
      header: t('admin.featureRequests.publishedCol'),
      enableSorting: false,
      cell: ({ row }) =>
        row.original.isPublished ? (
          <Badge variant="success">
            {t('admin.featureRequests.publishedBadge')}
          </Badge>
        ) : (
          <Badge variant="secondary">
            {t('admin.featureRequests.pendingBadge')}
          </Badge>
        ),
    },
    {
      id: 'actions',
      header: t('admin.cols.actions'),
      enableSorting: false,
      cell: ({ row }) => {
        const fr = row.original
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
              <DropdownMenuItem onSelect={() => setFormTarget(fr)}>
                <SquarePen className="size-4" />
                {t('common.edit')}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={publish.isPending}
                onSelect={() =>
                  publish.mutate({ id: fr.id, isPublished: !fr.isPublished })
                }>
                {fr.isPublished ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Send className="size-4" />
                )}
                {fr.isPublished
                  ? t('admin.featureRequests.unpublish')
                  : t('admin.featureRequests.publish')}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                disabled={remove.isPending}
                onSelect={() => setToDelete(fr)}>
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
      <DataTable<AdminFeatureRequest>
        queryKey={['admin', 'feature-requests', statusFilter, publishedFilter]}
        columns={columns}
        fetchPage={fetchPage}
        getRowId={(fr) => fr.id}
        searchable={false}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={publishedFilter} onValueChange={setPublishedFilter}>
              <SelectTrigger size="sm" className="w-[150px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>
                  {t('admin.featureRequests.filterAll')}
                </SelectItem>
                <SelectItem value="true">
                  {t('admin.featureRequests.publishedBadge')}
                </SelectItem>
                <SelectItem value="false">
                  {t('admin.featureRequests.pendingBadge')}
                </SelectItem>
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger size="sm" className="w-[160px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>
                  {t('admin.filter.allStatuses')}
                </SelectItem>
                {STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(`featureRequest.status.${s}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="sm" onClick={() => setFormTarget('new')}>
              <Plus />
              {t('admin.featureRequests.new')}
            </Button>
          </div>
        }
      />

      {formTarget !== null && (
        <FeatureRequestFormDialog
          key={formTarget === 'new' ? 'new' : formTarget.id}
          target={formTarget === 'new' ? null : formTarget}
          onClose={() => setFormTarget(null)}
          onSaved={() => {
            setFormTarget(null)
            void invalidate()
          }}
        />
      )}

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={t('admin.featureRequests.deleteTitle')}
        description={t('admin.featureRequests.deleteDesc', {
          title: toDelete?.title ?? '',
        })}
        confirmLabel={t('common.delete')}
        onConfirm={() => {
          if (toDelete) remove.mutate(toDelete.id)
        }}
      />
    </>
  )
}
