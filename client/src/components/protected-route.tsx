import { useAuth } from '@/contexts/auth-context'
import { consumeOauthRedirect } from '@/lib/oauth-redirect'
import { useEffect } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router'

export function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  // Post-OAuth landing: the Google flow returns to the app root, so restore the return
  // path persisted by GoogleAuthButton (guest on /p/:slug → back to the prototype).
  // consumeOauthRedirect only ever yields safe relative paths.
  useEffect(() => {
    if (isLoading || !isAuthenticated) return
    const redirect = consumeOauthRedirect()
    if (redirect) void navigate(redirect, { replace: true })
  }, [isLoading, isAuthenticated, navigate])

  if (isLoading) {
    return <RouteSpinner />
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return <Outlet />
}

function RouteSpinner() {
  return (
    <div className="flex min-h-svh w-full items-center justify-center">
      <div className="border-muted border-t-foreground size-6 animate-spin rounded-full border-2" />
    </div>
  )
}
