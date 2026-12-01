import { Card } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  adminService,
  type AnalyticsRange,
  type OnboardingAnalytics,
  type RevenueAnalytics,
  type TimePoint,
} from '@/services/adminService'
import { useQueries } from '@tanstack/react-query'
import { TrendingUp } from 'lucide-react'
import { useState } from 'react'
import type { DateRange } from 'react-day-picker'
import { useTranslation } from 'react-i18next'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { DateRangePicker, rangeToParams } from './date-range-picker'

const RANGES: AnalyticsRange[] = ['30d', '90d', '12m']

const formatUsd = (cents: number) =>
  `$${(cents / 100).toLocaleString(undefined, { maximumFractionDigits: 0 })}`

const formatCount = (n: number) => n.toLocaleString()
const formatDollars = (n: number) => `$${n.toLocaleString()}`

// Compact y-axis ticks: 1.2k / 3.4M so the axis stays narrow.
function formatCompact(n: number) {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}k`
  return String(n)
}

function formatDate(iso: string, range: AnalyticsRange) {
  const d = new Date(iso)
  return range === '12m'
    ? d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' })
    : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

// Merge several named series keyed by date into one aligned row set.
function mergeSeries(series: Record<string, TimePoint[]>) {
  const byDate = new Map<string, Record<string, number | string>>()
  for (const [key, points] of Object.entries(series)) {
    for (const p of points) {
      const row = byDate.get(p.date) ?? { date: p.date }
      row[key] = p.count
      byDate.set(p.date, row)
    }
  }
  return [...byDate.values()].sort((a, b) =>
    String(a.date).localeCompare(String(b.date)),
  )
}

// --- Recharts shared bits (SVG reads CSS vars directly, so colors are theme-reactive) ---

const AXIS_TICK = { fill: 'var(--muted-foreground)', fontSize: 11 }

interface TooltipEntry {
  name?: string
  value?: number | string
  color?: string
  dataKey?: string | number
}

function ChartTooltipContent({
  active,
  payload,
  label,
  formatter = formatCount,
}: {
  active?: boolean
  payload?: TooltipEntry[]
  label?: string
  formatter?: (n: number) => string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-popover text-popover-foreground min-w-32 rounded-lg border px-3 py-2 text-xs shadow-md">
      <p className="mb-1.5 font-medium">{label}</p>
      <div className="flex flex-col gap-1">
        {payload.map((item) => (
          <div
            key={String(item.dataKey)}
            className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5">
              <span
                className="size-2 rounded-[2px]"
                style={{ background: item.color }}
              />
              <span className="text-muted-foreground">{item.name}</span>
            </span>
            <span className="font-medium tabular-nums">
              {formatter(Number(item.value ?? 0))}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function ChartLegendContent({ payload }: { payload?: TooltipEntry[] }) {
  if (!payload?.length) return null
  return (
    <div className="flex items-center justify-end gap-4 pb-3">
      {payload.map((item) => (
        <span
          key={String(item.value)}
          className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <span
            className="size-2 rounded-[2px]"
            style={{ background: item.color }}
          />
          {item.name ?? item.value}
        </span>
      ))}
    </div>
  )
}

// Single-series filled line with a soft top-to-bottom gradient.
function AreaTrend({
  data,
  gradientId,
  name,
  valueFormatter,
}: {
  data: { label: string; value: number }[]
  gradientId: string
  name: string
  valueFormatter: (n: number) => string
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.28} />
            <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid
          vertical={false}
          stroke="var(--border)"
          strokeOpacity={0.6}
        />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          tick={AXIS_TICK}
          minTickGap={24}
          padding={{ left: 8, right: 8 }}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={40}
          tick={AXIS_TICK}
          tickFormatter={formatCompact}
          allowDecimals={false}
        />
        <Tooltip
          cursor={{ stroke: 'var(--border)', strokeWidth: 1 }}
          content={<ChartTooltipContent formatter={valueFormatter} />}
        />
        <Area
          type="monotone"
          dataKey="value"
          name={name}
          stroke="var(--chart-1)"
          strokeWidth={2}
          fill={`url(#${gradientId})`}
          dot={false}
          activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)' }}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

function ChartCard({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <Card className="flex flex-col gap-4 p-5">
      <h3 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
        {title}
      </h3>
      <div className="relative h-64 w-full">{children}</div>
    </Card>
  )
}

// Shown in place of a chart when a series has no data points in the range.
function EmptyChart({ label }: { label: string }) {
  return (
    <div className="text-muted-foreground/70 flex h-full w-full flex-col items-center justify-center gap-1.5">
      <TrendingUp className="size-6 opacity-40" strokeWidth={1.5} />
      <p className="text-sm">{label}</p>
    </div>
  )
}

export function AnalyticsCharts() {
  const { t } = useTranslation()
  const [rangeOption, setRangeOption] = useState<AnalyticsRange | 'custom'>(
    '30d',
  )
  const [customRange, setCustomRange] = useState<DateRange | undefined>()
  // 'custom' falls back to the 30d preset for the API until both ends are picked.
  const range: AnalyticsRange = rangeOption === 'custom' ? '30d' : rangeOption
  const customParams =
    rangeOption === 'custom' ? rangeToParams(customRange) : {}

  const ANALYTICS_STALE = 5 * 60 * 1000
  const [revenueQuery, usersQuery, engagementQuery, onboardingQuery] =
    useQueries({
      queries: [
        {
          queryKey: ['admin', 'analytics', 'revenue', range, customParams],
          queryFn: () =>
            adminService.revenueAnalytics({ range, ...customParams }),
          staleTime: ANALYTICS_STALE,
        },
        {
          queryKey: ['admin', 'analytics', 'users', range, customParams],
          queryFn: () => adminService.userAnalytics({ range, ...customParams }),
          staleTime: ANALYTICS_STALE,
        },
        {
          queryKey: ['admin', 'analytics', 'engagement', range, customParams],
          queryFn: () =>
            adminService.engagementAnalytics({ range, ...customParams }),
          staleTime: ANALYTICS_STALE,
        },
        {
          queryKey: ['admin', 'analytics', 'onboarding', range, customParams],
          queryFn: () =>
            adminService.onboardingAnalytics({ range, ...customParams }),
          staleTime: ANALYTICS_STALE,
        },
      ],
    })
  const revenue = revenueQuery.data
  const users = usersQuery.data
  const engagement = engagementQuery.data
  const onboarding = onboardingQuery.data

  const signupData =
    users?.signups.map((p) => ({
      label: formatDate(p.date, range),
      value: p.count,
    })) ?? []

  const collectedData =
    revenue?.collectedRevenue.map((p) => ({
      label: formatDate(p.date, range),
      value: p.amount / 100,
    })) ?? []

  // Engagement — grouped bars. Colors ordered orange/blue/green so no two
  // CVD-adjacent hues sit next to each other (validated, dataviz skill).
  const engagementRows = engagement
    ? mergeSeries({
        pins: engagement.pins,
        comments: engagement.comments,
        versions: engagement.versions,
      }).map((r) => ({
        label: formatDate(String(r.date), range),
        pins: Number(r.pins ?? 0),
        comments: Number(r.comments ?? 0),
        versions: Number(r.versions ?? 0),
      }))
    : []
  const engagementSeries = [
    { key: 'pins', label: t('admin.cols.pins'), color: 'var(--chart-3)' },
    {
      key: 'comments',
      label: t('admin.userDetail.comments'),
      color: 'var(--chart-1)',
    },
    {
      key: 'versions',
      label: t('admin.cols.versions'),
      color: 'var(--chart-2)',
    },
  ]

  const noData = t('admin.analytics.noData')
  const hasSignups = signupData.length > 0
  const hasRevenue = collectedData.length > 0
  const hasEngagement = engagementRows.length > 0

  return (
    <div className="flex flex-col gap-4">
      {/* Header: revenue KPIs + range selector */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Kpi
            label={t('admin.analytics.mrr')}
            value={revenue ? formatUsd(revenue.mrr) : null}
            hint={
              revenue?.estimated ? t('admin.analytics.estimated') : undefined
            }
          />
          <Kpi
            label={t('admin.analytics.arr')}
            value={revenue ? formatUsd(revenue.arr) : null}
          />
          <Kpi
            label={t('admin.analytics.collected')}
            value={revenue ? formatUsd(revenue.collectedTotal) : null}
            hint={t('admin.analytics.collectedHint')}
          />
          <Kpi
            label={t('admin.analytics.payingSubs')}
            value={revenue ? String(revenue.payingSubscriptions) : null}
          />
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={rangeOption}
            onValueChange={(v) =>
              setRangeOption(v as AnalyticsRange | 'custom')
            }>
            <SelectTrigger className="w-32" size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RANGES.map((r) => (
                <SelectItem key={r} value={r}>
                  {t(`admin.analytics.range.${r}`)}
                </SelectItem>
              ))}
              <SelectItem value="custom">
                {t('admin.analytics.custom')}
              </SelectItem>
            </SelectContent>
          </Select>
          {rangeOption === 'custom' && (
            <DateRangePicker value={customRange} onChange={setCustomRange} />
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title={t('admin.analytics.userGrowth')}>
          {!users ? (
            <Skeleton className="h-full w-full" />
          ) : !hasSignups ? (
            <EmptyChart label={noData} />
          ) : (
            <AreaTrend
              data={signupData}
              gradientId="fillSignups"
              name={t('admin.analytics.signups')}
              valueFormatter={formatCount}
            />
          )}
        </ChartCard>

        <ChartCard title={t('admin.analytics.collectedRevenue')}>
          {!revenue ? (
            <Skeleton className="h-full w-full" />
          ) : !hasRevenue ? (
            <EmptyChart label={noData} />
          ) : (
            <AreaTrend
              data={collectedData}
              gradientId="fillRevenue"
              name={t('admin.analytics.collectedRevenue')}
              valueFormatter={formatDollars}
            />
          )}
        </ChartCard>
      </div>

      <PlanChangesCard revenue={revenue} />

      <ChartCard title={t('admin.analytics.engagement')}>
        {!engagement ? (
          <Skeleton className="h-full w-full" />
        ) : !hasEngagement ? (
          <EmptyChart label={noData} />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={engagementRows}
              margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              barGap={4}
              barCategoryGap="24%">
              <CartesianGrid
                vertical={false}
                stroke="var(--border)"
                strokeOpacity={0.6}
              />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tick={AXIS_TICK}
                minTickGap={16}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={40}
                tick={AXIS_TICK}
                tickFormatter={formatCompact}
                allowDecimals={false}
              />
              <Tooltip
                cursor={{ fill: 'var(--muted)', fillOpacity: 0.4 }}
                content={<ChartTooltipContent formatter={formatCount} />}
              />
              <Legend
                verticalAlign="top"
                align="right"
                content={<ChartLegendContent />}
              />
              {engagementSeries.map((s) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  fill={s.color}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        )}
      </ChartCard>

      <OnboardingSection data={onboarding} />
    </div>
  )
}

// Who moved tier in this window (Pro↔Max) — upgrades bill a prorated charge immediately
// (already folded into "Collected" above via the subscription_payment_success webhook).
function PlanChangesCard({
  revenue,
}: {
  revenue: RevenueAnalytics | undefined
}) {
  const { t } = useTranslation()

  if (!revenue) {
    return (
      <Card className="p-5">
        <Skeleton className="h-24 w-full" />
      </Card>
    )
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <BreakdownCard
        title={t('admin.analytics.planChanges.upgrades')}
        entries={revenue.planChanges.upgrades.map((u) => ({
          key: u.tier,
          count: u.count,
        }))}
        labelFor={(tier) => tier}
      />
      <Card className="p-5">
        <h3 className="text-muted-foreground mb-4 text-xs font-semibold tracking-wider uppercase">
          {t('admin.analytics.planChanges.downgrades')}
        </h3>
        <p className="text-2xl font-semibold tabular-nums">
          {revenue.planChanges.downgrades}
        </p>
      </Card>
    </div>
  )
}

// Who started the wizard, how far they got, and what they answered — the signal for
// "are people finishing onboarding" and "who are our users" (team size / role / goal / tool).
function OnboardingSection({
  data,
}: {
  data: OnboardingAnalytics | undefined
}) {
  const { t } = useTranslation()

  if (!data) {
    return (
      <Card className="p-5">
        <Skeleton className="h-48 w-full" />
      </Card>
    )
  }

  const completionPct = Math.round(data.completionRate * 100)

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi
          label={t('admin.analytics.onboarding.started')}
          value={String(data.totalStarted)}
        />
        <Kpi
          label={t('admin.analytics.onboarding.completed')}
          value={String(data.completed)}
        />
        <Kpi
          label={t('admin.analytics.onboarding.skipped')}
          value={String(data.skipped)}
        />
        <Kpi
          label={t('admin.analytics.onboarding.completionRate')}
          value={`${completionPct}%`}
        />
      </div>

      <Card className="p-5">
        <h3 className="text-muted-foreground mb-4 text-xs font-semibold tracking-wider uppercase">
          {t('admin.analytics.onboarding.funnel')}
        </h3>
        {data.totalStarted === 0 ? (
          <p className="text-muted-foreground text-sm">
            {t('admin.analytics.noData')}
          </p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {data.funnel.map(({ step, count }) => (
              <FunnelRow
                key={step}
                label={t('admin.analytics.onboarding.step', { step })}
                count={count}
                total={data.totalStarted}
              />
            ))}
          </div>
        )}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <BreakdownCard
          title={t('admin.analytics.onboarding.teamSize')}
          entries={data.teamSize}
          labelFor={(key) => t(`onboarding.about.team.${key}`, key)}
        />
        <BreakdownCard
          title={t('admin.analytics.onboarding.role')}
          entries={data.roles}
          labelFor={(key) => t(`onboarding.about.role.${key}`, key)}
        />
        <BreakdownCard
          title={t('admin.analytics.onboarding.goal')}
          entries={data.goals}
          labelFor={(key) => t(`onboarding.goal.options.${key}.title`, key)}
        />
        <BreakdownCard
          title={t('admin.analytics.onboarding.tool')}
          entries={data.tools}
          labelFor={(key) => t(`onboarding.tool.options.${key}`, key)}
        />
      </div>
    </div>
  )
}

function FunnelRow({
  label,
  count,
  total,
}: {
  label: string
  count: number
  total: number
}) {
  const pct = total ? Math.round((count / total) * 100) : 0
  return (
    <div className="flex items-center gap-3">
      <span className="text-muted-foreground w-16 shrink-0 text-xs">
        {label}
      </span>
      <div className="bg-muted h-2 flex-1 overflow-hidden rounded-full">
        <div
          className="bg-primary h-full rounded-full transition-[width]"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-16 shrink-0 text-right text-xs tabular-nums">
        {count} ({pct}%)
      </span>
    </div>
  )
}

function BreakdownCard({
  title,
  entries,
  labelFor,
}: {
  title: string
  entries: { key: string; count: number }[]
  labelFor: (key: string) => string
}) {
  const total = entries.reduce((sum, e) => sum + e.count, 0)
  return (
    <Card className="p-5">
      <h3 className="text-muted-foreground mb-4 text-xs font-semibold tracking-wider uppercase">
        {title}
      </h3>
      {entries.length === 0 ? (
        <p className="text-muted-foreground text-sm">—</p>
      ) : (
        <div className="flex flex-col gap-2">
          {entries.map(({ key, count }) => (
            <div key={key} className="flex items-center justify-between gap-2">
              <span className="truncate text-sm">{labelFor(key)}</span>
              <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                {count} ({total ? Math.round((count / total) * 100) : 0}%)
              </span>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

function Kpi({
  label,
  value,
  hint,
}: {
  label: string
  value: string | null
  hint?: string
}) {
  return (
    <Card className="p-4">
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
        {label}
      </p>
      {value === null ? (
        <Skeleton className="mt-1.5 h-7 w-20" />
      ) : (
        <p className="mt-0.5 text-2xl font-semibold tabular-nums">{value}</p>
      )}
      {hint && (
        <p className="text-muted-foreground mt-0.5 text-[11px]">{hint}</p>
      )}
    </Card>
  )
}
