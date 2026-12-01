import { Button } from '@/components/ui/button'
import { saveOauthRedirect } from '@/lib/oauth-redirect'
import { authService } from '@/services/authService'
import { AxiosError } from 'axios'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

interface GoogleAuthButtonProps {
  label?: string
}

export function GoogleAuthButton({
  label = 'Continue with Google',
}: GoogleAuthButtonProps) {
  const [isLoading, setIsLoading] = useState(false)

  const handleClick = async () => {
    setIsLoading(true)
    try {
      const { url } = await authService.getGoogleAuthUrl()
      // The OAuth round-trip lands back on the app root — persist the intended return
      // path (?redirect= from /login|/signup) so ProtectedRoute can restore it.
      saveOauthRedirect(
        new URLSearchParams(window.location.search).get('redirect'),
      )
      window.location.href = url
    } catch (err) {
      setIsLoading(false)
      const message =
        err instanceof AxiosError ? err.response?.data?.message : null
      toast.error(message ?? 'Unable to start Google sign-in.')
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => void handleClick()}
      disabled={isLoading}
      className="w-full">
      {isLoading ? <Loader2 className="animate-spin" /> : <GoogleIcon />}
      {label}
    </Button>
  )
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
      />
    </svg>
  )
}
