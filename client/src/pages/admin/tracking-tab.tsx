import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { adminService, type ActivityEntry } from '@/services/adminService'
import type { ColumnDef } from '@tanstack/react-table'
import { useState } from 'react'
import type { DateRange } from 'react-day-picker'
import { useTranslation } from 'react-i18next'
import { DataTable, type FetchPageParams } from './data-table'
import { DateRangePicker, rangeToParams } from './date-range-picker'

// End-user activity actions emitted by ActivityService.
const ACTIONS = [
  'auth.login',
  'auth.register',
  'pin.create',
  'comment.create',
  'version.create',
  'version.approve',
  'version.deny',
  'ai.fix.applied',
  'project.create',
  'workspace.create',
  'apikey.create',
  'onboarding.step',
  'onboarding.completed',
  'subscription.upgrade',
  'subscription.downgrade',
]

export function TrackingTab() {
  const { t } = useTranslation()
  const [action, setAction] = useState('all')
  const [range, setRange] = useState<DateRange | undefined>()

  const fetchPage = (p: FetchPageParams) =>
    adminService.listActivity({
      page: p.page,
      pageSize: p.pageSize,
      sortBy: p.sortBy,
      sortDir: p.sortDir,
      ...(action !== 'all' ? { action } : {}),
      ...rangeToParams(range),
    })

  // Only createdAt is sortable (matches the BE whitelist).
  const columns: ColumnDef<ActivityEntry, unknown>[] = [
    {
      id: 'createdAt',
      header: t('admin.cols.when'),
      enableSorting: true,
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {new Date(row.original.createdAt).toLocaleString()}
        </span>
      ),
    },
    {
      id: 'actor',
      header: t('admin.cols.actor'),
      enableSorting: false,
      cell: ({ row }) => (
        <>
          <p className="font-medium">{row.original.userName}</p>
          {row.original.userEmail && (
            <p className="text-muted-foreground text-xs">
              {row.original.userEmail}
            </p>
          )}
        </>
      ),
    },
    {
      id: 'action',
      header: t('admin.cols.action'),
      enableSorting: false,
      cell: ({ row }) => (
        <Badge variant="outline" className="font-mono">
          {row.original.action}
        </Badge>
      ),
    },
    {
      id: 'target',
      header: t('admin.cols.target'),
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-xs">
          {row.original.targetType
            ? `${row.original.targetType}:${row.original.targetId}`
            : '—'}
        </span>
      ),
    },
    {
      id: 'ip',
      header: t('admin.tracking.ip'),
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground font-mono text-xs">
          {row.original.ip ?? '—'}
        </span>
      ),
    },
  ]

  return (
    <DataTable<ActivityEntry>
      queryKey={['admin', 'activity', action, rangeToParams(range)]}
      searchable={false}
      columns={columns}
      fetchPage={fetchPage}
      getRowId={(a) => a.id}
      toolbar={
        <>
          <Select value={action} onValueChange={setAction}>
            <SelectTrigger className="w-52" size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {t('admin.filter.allActions')}
              </SelectItem>
              {ACTIONS.map((a) => (
                <SelectItem key={a} value={a}>
                  {a}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DateRangePicker value={range} onChange={setRange} />
        </>
      }
    />
  )
}
