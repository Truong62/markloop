import {
  Check,
  ChevronsUpDown,
  CreditCard,
  Languages,
  LogOut,
  Monitor,
  Moon,
  Sparkles,
  Sun,
  UserCircle,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { UserAvatar } from '@/components/user-avatar'
import { useAuth } from '@/contexts/auth-context'
import { useTheme } from '@/contexts/theme-provider'
import { LANGUAGES } from '@/i18n'

// showAccountLinks=false hides the Account/Upgrade/Billing items — the admin
// build's router has no /settings or /pricing routes to navigate to.
export function NavUser({
  showAccountLinks = true,
}: {
  showAccountLinks?: boolean
}) {
  const { user, logout } = useAuth()
  const { setTheme } = useTheme()
  const { isMobile } = useSidebar()
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground">
              <UserAvatar
                name={user?.name ?? 'U'}
                src={user?.avatar}
                className="size-8 rounded-lg"
              />
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate text-sm font-medium">
                  {user?.name}
                </span>
                <span className="text-muted-foreground truncate text-[11px]">
                  {user?.email}
                </span>
              </div>
              <ChevronsUpDown className="text-muted-foreground ml-auto size-4 shrink-0" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>

          <DropdownMenuContent
            side={isMobile ? 'bottom' : 'right'}
            align="end"
            sideOffset={8}
            className="w-60">
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1.5 py-1.5">
                <UserAvatar
                  name={user?.name ?? 'U'}
                  src={user?.avatar}
                  className="size-8 rounded-lg"
                />
                <div className="min-w-0 flex-1 leading-tight">
                  <p className="text-foreground truncate text-sm font-medium">
                    {user?.name}
                  </p>
                  <p className="text-muted-foreground truncate text-[11px]">
                    {user?.email}
                  </p>
                </div>
              </div>
            </DropdownMenuLabel>

            <DropdownMenuSeparator />

            {showAccountLinks && (
              <>
                <DropdownMenuItem onClick={() => navigate('/settings')}>
                  <UserCircle />
                  {t('user.account')}
                </DropdownMenuItem>

                <DropdownMenuItem onClick={() => navigate('/pricing')}>
                  <Sparkles />
                  {t('user.upgrade')}
                </DropdownMenuItem>

                <DropdownMenuItem
                  onClick={() => navigate('/settings?tab=billing')}>
                  <CreditCard />
                  {t('user.billing')}
                </DropdownMenuItem>
              </>
            )}

            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <Sun />
                {t('user.theme')}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuItem onClick={() => setTheme('light')}>
                  <Sun />
                  {t('user.themeLight')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme('dark')}>
                  <Moon />
                  {t('user.themeDark')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme('system')}>
                  <Monitor />
                  {t('user.themeSystem')}
                </DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>

            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <Languages />
                {t('user.language')}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {LANGUAGES.map((lng) => (
                  <DropdownMenuItem
                    key={lng.code}
                    onClick={() => void i18n.changeLanguage(lng.code)}>
                    <span className="flex-1">{lng.label}</span>
                    {i18n.resolvedLanguage === lng.code && (
                      <Check className="text-accent-foreground" />
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>

            <DropdownMenuSeparator />

            <DropdownMenuItem variant="destructive" onClick={logout}>
              <LogOut />
              {t('user.logout')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
