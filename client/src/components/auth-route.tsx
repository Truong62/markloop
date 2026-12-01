import { useAuth } from '@/contexts/auth-context'
import { Navigate, Outlet, useLocation } from 'react-router'

interface LocationState {
  from?: { pathname: string }
}

export function AuthRoute() {
  const { isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="flex min-h-svh w-full items-center justify-center">
        <div className="border-muted border-t-foreground size-6 animate-spin rounded-full border-2" />
      </div>
    )
  }

  if (isAuthenticated) {
    const from = (location.state as LocationState | null)?.from?.pathname ?? '/'
    return <Navigate to={from} replace />
  }

  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <Outlet />
      </div>
    </div>
  )
}
