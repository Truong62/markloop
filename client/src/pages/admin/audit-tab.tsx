import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { adminService, type AuditEntry } from '@/services/adminService'
import type { ColumnDef } from '@tanstack/react-table'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import type { DateRange } from 'react-day-picker'
import { useTranslation } from 'react-i18next'
import { DataTable, type FetchPageParams } from './data-table'
import { DateRangePicker, rangeToParams } from './date-range-picker'

// Known action values emitted by the audit service (admin mutations).
const ACTIONS = [
  'user.update',
  'user.delete',
  'user.impersonate',
  'project.update',
  'project.delete',
  'workspace.delete',
  'plan.update',
]

// Timestamp cell that expands to reveal the entry's JSON metadata inline.
function AuditWhenCell({ entry }: { entry: AuditEntry }) {
  const [open, setOpen] = useState(false)
  const hasMeta =
    entry.metadata != null &&
    typeof entry.metadata === 'object' &&
    Object.keys(entry.metadata as object).length > 0

  return (
    <div className="text-muted-foreground">
      <button
        type="button"
        disabled={!hasMeta}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1 disabled:cursor-default">
        {hasMeta &&
          (open ? (
            <ChevronDown className="size-3.5" />
          ) : (
            <ChevronRight className="size-3.5" />
          ))}
        {new Date(entry.createdAt).toLocaleString()}
      </button>
      {hasMeta && open && (
        <pre className="bg-muted/50 mt-2 max-w-[32rem] overflow-x-auto rounded-md border p-3 text-xs">
          {JSON.stringify(entry.metadata, null, 2)}
        </pre>
      )}
    </div>
  )
}

export function AuditTab() {
  const { t } = useTranslation()
  const [action, setAction] = useState('all')
  const [range, setRange] = useState<DateRange | undefined>()

  const fetchPage = (p: FetchPageParams) =>
    adminService.listAudit({
      page: p.page,
      pageSize: p.pageSize,
      sortBy: p.sortBy,
      sortDir: p.sortDir,
      ...(action !== 'all' ? { action } : {}),
      ...rangeToParams(range),
    })

  // Only createdAt is sortable (matches the BE whitelist).
  const columns: ColumnDef<AuditEntry, unknown>[] = [
    {
      id: 'createdAt',
      header: t('admin.cols.when'),
      enableSorting: true,
      cell: ({ row }) => <AuditWhenCell entry={row.original} />,
    },
    {
      id: 'actor',
      header: t('admin.cols.actor'),
      enableSorting: false,
      cell: ({ row }) => (
        <span className="font-medium">{row.original.actorName}</span>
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
          {row.original.targetType}:{row.original.targetId}
        </span>
      ),
    },
  ]

  return (
    <DataTable<AuditEntry>
      queryKey={['admin', 'audit', action, rangeToParams(range)]}
      searchable={false}
      columns={columns}
      fetchPage={fetchPage}
      getRowId={(a) => a.id}
      toolbar={
        <>
          <Select value={action} onValueChange={setAction}>
            <SelectTrigger className="w-48" size="sm">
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
