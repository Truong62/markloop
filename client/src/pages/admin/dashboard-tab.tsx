import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useAdminRealtime } from '@/hooks/useAdminRealtime'
import { cn } from '@/lib/utils'
import { adminService } from '@/services/adminService'
import { useQuery } from '@tanstack/react-query'
import type { LucideIcon } from 'lucide-react'
import {
  Building2,
  CreditCard,
  FolderKanban,
  Radio,
  ShieldX,
  UserCheck,
  Users,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { AnalyticsCharts } from './analytics-charts'

interface Metric {
  labelKey: string
  value: number
  icon: LucideIcon
  tint: string
}

export function DashboardTab() {
  const { t } = useTranslation()
  const { online, connected } = useAdminRealtime()
  const { data: stats } = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: () => adminService.stats(),
    // Matches the server-side stats cache TTL (2 min).
    staleTime: 2 * 60 * 1000,
  })

  if (!stats) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Card key={i} className="p-5">
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-6 w-12" />
              </div>
            </div>
          </Card>
        ))}
      </div>
    )
  }

  const metrics: Metric[] = [
    {
      labelKey: 'admin.stats.users',
      value: stats.users.total,
      icon: Users,
      tint: 'bg-primary/10 text-primary',
    },
    {
      labelKey: 'admin.stats.active',
      value: stats.users.active,
      icon: UserCheck,
      tint: 'bg-success/15 text-success',
    },
    {
      labelKey: 'admin.stats.blocked',
      value: stats.users.blocked,
      icon: ShieldX,
      tint: 'bg-destructive/15 text-destructive',
    },
    {
      labelKey: 'admin.stats.projects',
      value: stats.projects.total,
      icon: FolderKanban,
      tint: 'bg-info/15 text-info',
    },
    {
      labelKey: 'admin.stats.workspaces',
      value: stats.workspaces,
      icon: Building2,
      tint: 'bg-warning/20 text-warning-foreground dark:bg-warning/15 dark:text-warning',
    },
    {
      labelKey: 'admin.stats.subscriptions',
      value: stats.subscriptions.active,
      icon: CreditCard,
      tint: 'bg-primary/10 text-primary',
    },
    {
      labelKey: 'admin.stats.online',
      value: online,
      icon: Radio,
      tint: 'bg-success/15 text-success',
    },
  ]

  const tiers = Object.entries(stats.subscriptions.byTier)

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.map(({ labelKey, value, icon: Icon, tint }) => (
          <Card key={labelKey} className="p-5">
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'flex size-10 shrink-0 items-center justify-center rounded-lg',
                  tint,
                )}>
                <Icon className="size-5" />
              </div>
              <div className="min-w-0">
                <p className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium tracking-wide uppercase">
                  {t(labelKey)}
                  {labelKey === 'admin.stats.online' && (
                    <span
                      className={cn(
                        'size-2 rounded-full',
                        connected
                          ? 'bg-success animate-pulse'
                          : 'bg-muted-foreground',
                      )}
                    />
                  )}
                </p>
                <p className="mt-0.5 text-2xl font-semibold tabular-nums">
                  {value.toLocaleString()}
                </p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <AnalyticsCharts />

      {tiers.length > 0 && (
        <Card className="p-5">
          <h2 className="text-muted-foreground mb-4 text-xs font-medium tracking-wide uppercase">
            {t('admin.byTier')}
          </h2>
          <div className="flex flex-col gap-3">
            {tiers.map(([tier, count]) => (
              <div key={tier} className="flex items-center justify-between">
                <span className="text-sm font-medium capitalize">{tier}</span>
                <span className="text-muted-foreground text-sm tabular-nums">
                  {count.toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
