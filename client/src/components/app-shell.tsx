import { HeaderSlotProvider } from '@/components/header-slot'
import { NavUser } from '@/components/nav-user'
import { NotificationBell } from '@/components/notification-bell'
import { SidebarShell, type ShellNavItem } from '@/components/sidebar-shell'
import { NotificationsProvider } from '@/contexts/notifications-context'
import {
  Bell,
  Building2,
  LayoutGrid,
  Lightbulb,
  Settings,
  Sparkles,
  SquareTerminal,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router'

const NAV: ReadonlyArray<ShellNavItem> = [
  { to: '/', labelKey: 'nav.projects', icon: LayoutGrid, end: true },
  {
    to: '/workspaces',
    labelKey: 'nav.workspaces',
    icon: Building2,
    end: false,
  },
  {
    to: '/notifications',
    labelKey: 'nav.notifications',
    icon: Bell,
    end: false,
  },
  { to: '/mcp', labelKey: 'nav.mcp', icon: SquareTerminal, end: false },
  {
    to: '/feature-request',
    labelKey: 'nav.featureRequest',
    icon: Lightbulb,
    end: false,
  },
  {
    to: '/subscription',
    labelKey: 'nav.subscription',
    icon: Sparkles,
    end: false,
  },
  { to: '/settings', labelKey: 'nav.settings', icon: Settings, end: false },
]

export function AppShell() {
  const { t } = useTranslation()
  const [headerLeft, setHeaderLeft] = useState<HTMLDivElement | null>(null)
  const [headerRight, setHeaderRight] = useState<HTMLDivElement | null>(null)
  return (
    <NotificationsProvider>
      <SidebarShell
        nav={NAV}
        footer={<NavUser />}
        brand={
          <>
            <img
              src="/markloop-logo.svg"
              alt="Markloop"
              className="size-8 shrink-0 rounded-lg"
            />
            <div className="grid flex-1 text-left leading-tight">
              <span className="font-heading truncate text-sm font-semibold">
                {t('common.appName')}
              </span>
              <span className="text-muted-foreground truncate text-[11px]">
                {t('common.brandTagline')}
              </span>
            </div>
          </>
        }
        headerContent={
          <>
            <div
              ref={setHeaderLeft}
              className="flex min-w-0 flex-1 items-center gap-2"
            />
            <div
              ref={setHeaderRight}
              className="flex shrink-0 items-center gap-3"
            />
            <NotificationBell />
          </>
        }>
        <HeaderSlotProvider value={{ left: headerLeft, right: headerRight }}>
          <Outlet />
        </HeaderSlotProvider>
      </SidebarShell>
    </NotificationsProvider>
  )
}
