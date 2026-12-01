import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar'
import { cn } from '@/lib/utils'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, useMatch } from 'react-router'

export interface ShellNavItem {
  to: string
  labelKey: string
  icon: LucideIcon
  // end=true → exact match only; end=false → prefix match so nested/detail
  // URLs (e.g. /users/:id) keep the parent item highlighted.
  end: boolean
}

function NavMenuItem({ item }: { item: ShellNavItem }) {
  const { to, labelKey, icon: Icon, end } = item
  const match = useMatch({ path: to, end })
  const { isMobile, setOpenMobile } = useSidebar()
  const { t } = useTranslation()

  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={!!match} tooltip={t(labelKey)}>
        <NavLink
          to={to}
          end={end}
          onClick={() => {
            if (isMobile) setOpenMobile(false)
          }}>
          <Icon />
          <span>{t(labelKey)}</span>
        </NavLink>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

// Shared app chrome for both build targets (app + admin): collapsible icon
// sidebar with brand header, nav list, footer (typically <NavUser />), and an
// inset column with a sticky header. Only the content differs per target.
export function SidebarShell({
  brand,
  nav,
  footer,
  headerContent,
  insetClassName,
  mainClassName,
  children,
}: {
  brand: ReactNode
  nav: ReadonlyArray<ShellNavItem>
  footer: ReactNode
  headerContent?: ReactNode
  insetClassName?: string
  mainClassName?: string
  children: ReactNode
}) {
  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" asChild>
                <NavLink to="/">{brand}</NavLink>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarMenu>
              {nav.map((item) => (
                <NavMenuItem key={item.to} item={item} />
              ))}
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>{footer}</SidebarFooter>

        <SidebarRail />
      </Sidebar>

      <SidebarInset className={insetClassName}>
        <header className="bg-background/80 sticky top-0 z-20 flex h-12 shrink-0 items-center gap-2 border-b px-3 backdrop-blur">
          <SidebarTrigger className="-ml-1" />
          {headerContent}
        </header>
        <main className={cn('min-w-0 flex-1', mainClassName)}>{children}</main>
      </SidebarInset>
    </SidebarProvider>
  )
}
