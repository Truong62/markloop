import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import type { Paginated, SortDir } from '@/services/adminService'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  type SortingState,
  useReactTable,
} from '@tanstack/react-table'
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Inbox,
  Search,
} from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

const PAGE_SIZES = [10, 20, 50, 100]
// Client-side bulk loops one request per row — keep selections small (ponytail: BE bulk endpoint if this hurts).
export const BULK_LIMIT = 50

export interface FetchPageParams {
  query: string
  page: number
  pageSize: number
  sortBy?: string
  sortDir?: SortDir
}

export function DataTable<T>({
  queryKey,
  columns,
  fetchPage,
  searchable = true,
  toolbar,
  bulkBar,
  getRowId,
}: {
  queryKey: readonly unknown[]
  columns: ColumnDef<T, unknown>[]
  fetchPage: (p: FetchPageParams) => Promise<Paginated<T>>
  searchable?: boolean
  /** Filter controls rendered next to the search box (selects, date pickers). */
  toolbar?: ReactNode
  /** Renders when rows are selected; receives selected rows + a clear() callback. */
  bulkBar?: (selected: T[], clear: () => void) => ReactNode
  getRowId: (row: T) => string
}) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [sorting, setSorting] = useState<SortingState>([])
  const [rowSelection, setRowSelection] = useState<Record<string, boolean>>({})
  const debouncedQuery = useDebouncedValue(query, 300)

  const sortBy = sorting[0]?.id
  const sortDir: SortDir | undefined = sorting[0]
    ? sorting[0].desc
      ? 'desc'
      : 'asc'
    : undefined

  // Reset page (and selection) when the dataset shape changes — same guard as the old AdminTable.
  const datasetKey = JSON.stringify([
    queryKey,
    debouncedQuery,
    pageSize,
    sortBy,
    sortDir,
  ])
  const [lastDatasetKey, setLastDatasetKey] = useState(datasetKey)
  if (datasetKey !== lastDatasetKey) {
    setLastDatasetKey(datasetKey)
    setPage(1)
    setRowSelection({})
  }

  const { data, isFetching } = useQuery({
    queryKey: [...queryKey, debouncedQuery, page, pageSize, sortBy, sortDir],
    queryFn: () =>
      fetchPage({ query: debouncedQuery, page, pageSize, sortBy, sortDir }),
    placeholderData: keepPreviousData,
  })

  const selectionColumn: ColumnDef<T, unknown> = {
    id: '__select',
    enableSorting: false,
    header: ({ table }) => (
      <Checkbox
        checked={table.getIsAllPageRowsSelected()}
        onCheckedChange={(v) => table.toggleAllPageRowsSelected(!!v)}
        aria-label={t('admin.table.selectAll')}
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        checked={row.getIsSelected()}
        disabled={
          !row.getIsSelected() && Object.keys(rowSelection).length >= BULK_LIMIT
        }
        onCheckedChange={(v) => row.toggleSelected(!!v)}
        aria-label={t('admin.table.selectRow')}
      />
    ),
  }

  const table = useReactTable({
    data: data?.items ?? [],
    columns: bulkBar ? [selectionColumn, ...columns] : columns,
    getRowId,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualPagination: true,
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    state: { sorting, rowSelection },
    enableRowSelection: true,
  })

  const loading = isFetching && data === undefined
  const total = data?.total ?? 0
  const pages = data
    ? Math.max(1, Math.ceil(total / (data.pageSize || pageSize)))
    : 1
  const isEmpty = !loading && data !== undefined && data.items.length === 0
  const selectedRows = table.getSelectedRowModel().rows.map((r) => r.original)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        {searchable && (
          <div className="relative w-full max-w-xs">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('admin.searchPlaceholder')}
              className="pl-8"
            />
          </div>
        )}
        {toolbar}
        {!loading && (
          <span className="text-muted-foreground ml-auto shrink-0 text-sm tabular-nums">
            {t('admin.results', { count: total })}
          </span>
        )}
      </div>

      {selectedRows.length > 0 && bulkBar && (
        <div className="bg-muted/60 flex items-center gap-3 rounded-lg border px-3 py-2">
          <span className="text-sm font-medium tabular-nums">
            {t('admin.table.selected', { count: selectedRows.length })}
          </span>
          {bulkBar(selectedRows, () => setRowSelection({}))}
        </div>
      )}

      <div className="bg-card overflow-hidden rounded-xl border">
        {isEmpty ? (
          <EmptyState icon={Inbox} title={t('admin.empty')} />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((hg) => (
                  <TableRow
                    key={hg.id}
                    className="bg-muted/50 hover:bg-muted/50">
                    {hg.headers.map((h) => (
                      <TableHead
                        key={h.id}
                        className="text-muted-foreground h-10 px-4 text-xs font-medium tracking-wide uppercase">
                        {h.column.getCanSort() ? (
                          <button
                            type="button"
                            className="hover:text-foreground -ml-1 flex items-center gap-1 rounded px-1 uppercase"
                            onClick={h.column.getToggleSortingHandler()}>
                            {flexRender(
                              h.column.columnDef.header,
                              h.getContext(),
                            )}
                            {h.column.getIsSorted() === 'asc' ? (
                              <ArrowUp className="size-3" />
                            ) : h.column.getIsSorted() === 'desc' ? (
                              <ArrowDown className="size-3" />
                            ) : (
                              <ChevronsUpDown className="size-3 opacity-50" />
                            )}
                          </button>
                        ) : (
                          flexRender(h.column.columnDef.header, h.getContext())
                        )}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {loading
                  ? Array.from({ length: 8 }).map((_, r) => (
                      <TableRow key={r}>
                        {table.getAllColumns().map((c) => (
                          <TableCell key={c.id} className="px-4 py-3">
                            <Skeleton className="h-4 w-24" />
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  : table.getRowModel().rows.map((row) => (
                      <TableRow
                        key={row.id}
                        data-state={
                          row.getIsSelected() ? 'selected' : undefined
                        }>
                        {row.getVisibleCells().map((cell) => (
                          <TableCell key={cell.id} className="px-4 py-3">
                            {flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext(),
                            )}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
              </TableBody>
            </Table>
          </div>
        )}

        {!isEmpty && (
          <div className="bg-card flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
            <div className="flex items-center gap-2">
              <Select
                value={String(pageSize)}
                onValueChange={(v) => setPageSize(Number(v))}>
                <SelectTrigger
                  size="sm"
                  className="w-[70px]"
                  aria-label={t('admin.table.pageSize')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAGE_SIZES.map((s) => (
                    <SelectItem key={s} value={String(s)}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-muted-foreground text-sm">
                {t('admin.table.perPage')}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-muted-foreground text-sm tabular-nums">
                {t('admin.pagination.page', { page, pages })}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={t('admin.pagination.prev')}
                  disabled={loading || page <= 1}
                  onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeft className="size-4" />
                </Button>
                <Input
                  type="number"
                  min={1}
                  max={pages}
                  value={page}
                  onChange={(e) => {
                    const n = Number(e.target.value)
                    if (Number.isInteger(n) && n >= 1 && n <= pages) setPage(n)
                  }}
                  className="h-8 w-14 text-center tabular-nums"
                  aria-label={t('admin.table.jumpTo')}
                />
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={t('admin.pagination.next')}
                  disabled={loading || page >= pages}
                  onClick={() => setPage((p) => p + 1)}>
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
