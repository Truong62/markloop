import { GoogleAuthButton } from '@/components/google-auth-button'
import { OtpStep } from '@/components/otp-step'
import { TotpStep } from '@/components/totp-step'
import { PageTitle } from '@/components/page-title'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/contexts/auth-context'
import { clearOauthRedirect } from '@/lib/oauth-redirect'
import { apiErrorMessage } from '@/lib/utils'
import { authService, type OtpRequiredResponse } from '@/services/authService'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'

interface LocationState {
  from?: { pathname: string }
}

export default function Login({
  hideSignup = false,
}: {
  hideSignup?: boolean
}) {
  const { login, completeAuth } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const [otpChallenge, setOtpChallenge] = useState<OtpRequiredResponse | null>(
    null,
  )
  // When 2FA is on, the account skips the email OTP; we hold the credentials to re-submit with the TOTP code.
  const [totpCreds, setTotpCreds] = useState<{
    email: string
    password: string
  } | null>(null)

  const loginSchema = z.object({
    email: z.email(t('auth.validation.email')),
    password: z.string().min(1, t('auth.validation.passwordRequired')),
  })
  type LoginValues = z.infer<typeof loginSchema>

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const redirectAfterLogin = () => {
    // Signed in with a password — drop any redirect saved by an abandoned Google attempt
    // so it can't hijack a later protected-route mount.
    clearOauthRedirect()
    // Prefer the ?redirect= query (survives reload + the login↔signup hop), then router state, then home.
    const params = new URLSearchParams(location.search)
    const from =
      params.get('redirect') ||
      (location.state as LocationState | null)?.from?.pathname ||
      '/'
    navigate(from, { replace: true })
  }

  const onSubmit = async (values: LoginValues) => {
    try {
      const result = await login({
        email: values.email,
        password: values.password,
      })
      if (result.status === 'require_otp') {
        setOtpChallenge(result)
        return
      }
      if (result.status === 'require_totp') {
        setTotpCreds({ email: values.email, password: values.password })
        return
      }
      redirectAfterLogin()
    } catch (err) {
      toast.error(apiErrorMessage(err, t('auth.signInFail')))
    }
  }

  const verifyTotp = async (payload: {
    totpCode?: string
    recoveryCode?: string
  }) => {
    if (!totpCreds) return
    const result = await login({ ...totpCreds, ...payload })
    if (result.status === 'success') redirectAfterLogin()
  }

  const verifyOtp = async (code: string, trustDevice: boolean) => {
    if (!otpChallenge) return
    const result = await authService.verifyLogin({
      otpToken: otpChallenge.otpToken,
      code,
      trustDevice,
    })
    completeAuth(result)
    redirectAfterLogin()
  }

  const resendOtp = async () => {
    if (!otpChallenge) return { expiresIn: 0 }
    const next = await authService.resendOtp(otpChallenge.otpToken)
    setOtpChallenge(next)
    return { expiresIn: next.expiresIn }
  }

  if (totpCreds) {
    return (
      <Card>
        <PageTitle title={t('auth.signIn')} />
        <CardHeader>
          <CardTitle className="text-xl">{t('auth.totp.title')}</CardTitle>
          <CardDescription>{t('auth.totp.desc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <TotpStep onSubmit={verifyTotp} onBack={() => setTotpCreds(null)} />
        </CardContent>
      </Card>
    )
  }

  if (otpChallenge) {
    return (
      <Card>
        <PageTitle title={t('auth.signIn')} />
        <CardHeader>
          <CardTitle className="text-xl">{t('auth.otp.title')}</CardTitle>
          <CardDescription>{t('auth.otp.newDeviceDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <OtpStep
            key={otpChallenge.otpToken}
            maskedIdentifier={otpChallenge.maskedIdentifier}
            expiresIn={otpChallenge.expiresIn}
            showTrustDevice
            onSubmit={verifyOtp}
            onResend={resendOtp}
            onBack={() => setOtpChallenge(null)}
          />
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <PageTitle title={t('auth.signIn')} />
      <CardHeader>
        <CardTitle className="text-xl">{t('auth.loginTitle')}</CardTitle>
        <CardDescription>{t('auth.loginDesc')}</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex flex-col gap-4">
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('auth.email')}</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      autoComplete="email"
                      placeholder={t('auth.emailPlaceholder')}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem className="relative">
                  <FormLabel>{t('auth.password')}</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      autoComplete="current-password"
                      placeholder="••••••••"
                      {...field}
                    />
                  </FormControl>
                  <Link
                    to="/forgot-password"
                    className="text-muted-foreground hover:text-foreground absolute top-0 right-0 text-sm underline-offset-4 hover:underline">
                    {t('auth.forgotPassword')}
                  </Link>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button
              type="submit"
              disabled={form.formState.isSubmitting}
              className="mt-2">
              {form.formState.isSubmitting && (
                <Loader2 className="animate-spin" />
              )}
              {form.formState.isSubmitting
                ? t('auth.signingIn')
                : t('auth.signIn')}
            </Button>

            {!hideSignup && (
              <>
                <div className="flex items-center gap-3">
                  <span className="bg-border h-px flex-1" />
                  <span className="text-muted-foreground text-xs">
                    {t('auth.or')}
                  </span>
                  <span className="bg-border h-px flex-1" />
                </div>

                <GoogleAuthButton />

                <p className="text-muted-foreground text-center text-sm">
                  {t('auth.noAccount')}{' '}
                  <Link
                    to={`/signup${location.search}`}
                    className="text-foreground underline-offset-4 hover:underline">
                    {t('auth.signUp')}
                  </Link>
                </p>
              </>
            )}
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}
