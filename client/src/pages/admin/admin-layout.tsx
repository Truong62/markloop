import { NavUser } from '@/components/nav-user'
import { SidebarShell, type ShellNavItem } from '@/components/sidebar-shell'
import { Badge } from '@/components/ui/badge'
import {
  Activity,
  Building2,
  CreditCard,
  FolderKanban,
  LayoutDashboard,
  Lightbulb,
  ScrollText,
  Users,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

const NAV: ReadonlyArray<ShellNavItem> = [
  {
    to: '/',
    labelKey: 'admin.tabs.dashboard',
    icon: LayoutDashboard,
    end: true,
  },
  { to: '/users', labelKey: 'admin.tabs.users', icon: Users, end: false },
  {
    to: '/projects',
    labelKey: 'admin.tabs.projects',
    icon: FolderKanban,
    end: false,
  },
  {
    to: '/workspaces',
    labelKey: 'admin.tabs.workspaces',
    icon: Building2,
    end: false,
  },
  {
    to: '/billing',
    labelKey: 'admin.tabs.billing',
    icon: CreditCard,
    end: false,
  },
  {
    to: '/feature-requests',
    labelKey: 'admin.tabs.featureRequests',
    icon: Lightbulb,
    end: false,
  },
  {
    to: '/tracking',
    labelKey: 'admin.tabs.tracking',
    icon: Activity,
    end: false,
  },
  { to: '/audit', labelKey: 'admin.tabs.audit', icon: ScrollText, end: false },
]

function isNavActive(item: ShellNavItem, pathname: string) {
  return item.end ? pathname === item.to : pathname.startsWith(item.to)
}

export function AdminLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()

  const activeLabel = t(
    NAV.find((n) => isNavActive(n, pathname))?.labelKey ?? 'admin.title',
  )

  return (
    <SidebarShell
      nav={NAV}
      footer={<NavUser showAccountLinks={false} />}
      brand={
        <>
          <div className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-semibold">
            {t('admin.brand.name').charAt(0)}
          </div>
          <div className="flex flex-1 items-center gap-1.5 text-left leading-tight">
            <span className="font-heading truncate text-sm font-semibold">
              {t('admin.brand.name')}
            </span>
            <Badge variant="secondary">{t('admin.brand.label')}</Badge>
          </div>
        </>
      }
      headerContent={
        <h1 className="font-heading text-base font-semibold tracking-tight">
          {activeLabel}
        </h1>
      }
      insetClassName="h-svh overflow-hidden"
      mainClassName="overflow-y-auto p-6">
      {children}
    </SidebarShell>
  )
}
