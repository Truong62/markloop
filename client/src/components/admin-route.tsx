import { useAuth } from '@/contexts/auth-context'
import { useTranslation } from 'react-i18next'
import { Navigate, Outlet } from 'react-router'

export function AdminRoute() {
  const { user, isLoading } = useAuth()
  const { t } = useTranslation()
  if (isLoading) return null
  if (!user) return <Navigate to="/login" replace />
  if (user.roleName !== 'admin')
    return (
      <div className="text-muted-foreground p-10 text-center text-sm">
        {t('admin.noAccess')}
      </div>
    )
  return <Outlet />
}
