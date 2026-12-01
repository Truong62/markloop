import { GoogleAuthButton } from '@/components/google-auth-button'
import { OtpStep } from '@/components/otp-step'
import { PageTitle } from '@/components/page-title'
import { PasswordRequirements } from '@/components/password-requirements'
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
import { passwordSchema } from '@/lib/password'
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

type SignupValues = {
  name: string
  email: string
  phoneNumber?: string
  password: string
  confirmPassword: string
}

export default function SignUp() {
  const { completeAuth } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const [otpChallenge, setOtpChallenge] = useState<OtpRequiredResponse | null>(
    null,
  )

  const signupSchema = z
    .object({
      name: z.string().min(2, t('auth.validation.nameMin')),
      email: z.email(t('auth.validation.email')),
      phoneNumber: z
        .string()
        .min(9, t('auth.validation.phoneMin'))
        .max(16, t('auth.validation.phoneMax'))
        .optional()
        .or(z.literal('')),
      password: passwordSchema(t),
      confirmPassword: z.string(),
    })
    .refine((data) => data.password === data.confirmPassword, {
      message: t('auth.validation.passwordMismatch'),
      path: ['confirmPassword'],
    })

  const form = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      name: '',
      email: '',
      phoneNumber: '',
      password: '',
      confirmPassword: '',
    },
  })

  const onSubmit = async (values: SignupValues) => {
    try {
      const result = await authService.register({
        name: values.name,
        email: values.email,
        password: values.password,
        confirmPassword: values.confirmPassword,
        phoneNumber: values.phoneNumber || undefined,
      })
      setOtpChallenge(result)
    } catch (err) {
      toast.error(apiErrorMessage(err, t('auth.createFail')))
    }
  }

  const verifyOtp = async (code: string, trustDevice: boolean) => {
    if (!otpChallenge) return
    const result = await authService.verifyRegister({
      otpToken: otpChallenge.otpToken,
      code,
      trustDevice,
    })
    completeAuth(result)
    toast.success(t('auth.created'))
    // Return to where a guest came from (e.g. a shared prototype) if ?redirect= is present.
    const redirect = new URLSearchParams(location.search).get('redirect') || '/'
    navigate(redirect, { replace: true })
  }

  const resendOtp = async () => {
    if (!otpChallenge) return { expiresIn: 0 }
    const next = await authService.resendOtp(otpChallenge.otpToken)
    setOtpChallenge(next)
    return { expiresIn: next.expiresIn }
  }

  if (otpChallenge) {
    return (
      <Card>
        <PageTitle title={t('auth.signUp')} />
        <CardHeader>
          <CardTitle className="text-xl">{t('auth.otp.title')}</CardTitle>
          <CardDescription>{t('auth.otp.registerDesc')}</CardDescription>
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
      <PageTitle title={t('auth.signUp')} />
      <CardHeader>
        <CardTitle className="text-xl">{t('auth.signupTitle')}</CardTitle>
        <CardDescription>{t('auth.signupDesc')}</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex flex-col gap-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('auth.name')}</FormLabel>
                  <FormControl>
                    <Input
                      type="text"
                      autoComplete="name"
                      placeholder={t('auth.namePlaceholder')}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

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
              name="phoneNumber"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('auth.phone')}</FormLabel>
                  <FormControl>
                    <Input
                      type="tel"
                      autoComplete="tel"
                      placeholder="0123456789"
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
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel>{t('auth.password')}</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      autoComplete="new-password"
                      placeholder={t('auth.passwordPlaceholder')}
                      {...field}
                    />
                  </FormControl>
                  <PasswordRequirements
                    password={field.value}
                    showUnmet={fieldState.invalid}
                  />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('auth.confirmPassword')}</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      autoComplete="new-password"
                      placeholder="••••••••"
                      {...field}
                    />
                  </FormControl>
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
                ? t('auth.creatingAccount')
                : t('auth.createAccount')}
            </Button>

            <div className="flex items-center gap-3">
              <span className="bg-border h-px flex-1" />
              <span className="text-muted-foreground text-xs">
                {t('auth.or')}
              </span>
              <span className="bg-border h-px flex-1" />
            </div>

            <GoogleAuthButton />

            <p className="text-muted-foreground text-center text-sm">
              {t('auth.hasAccount')}{' '}
              <Link
                to={`/login${location.search}`}
                className="text-foreground underline-offset-4 hover:underline">
                {t('auth.signIn')}
              </Link>
            </p>
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}
