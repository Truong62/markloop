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
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'

type Step =
  | { name: 'email' }
  | { name: 'otp'; challenge: OtpRequiredResponse }
  | { name: 'password'; otpToken: string }

export default function ForgotPassword() {
  const { completeAuth } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>({ name: 'email' })

  const emailSchema = z.object({
    email: z.email(t('auth.validation.email')),
  })
  type EmailValues = z.infer<typeof emailSchema>

  const emailForm = useForm<EmailValues>({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: '' },
  })

  const resetSchema = z
    .object({
      newPassword: passwordSchema(t),
      confirmNewPassword: z.string(),
    })
    .refine((data) => data.newPassword === data.confirmNewPassword, {
      message: t('auth.validation.passwordMismatch'),
      path: ['confirmNewPassword'],
    })
  type ResetValues = z.infer<typeof resetSchema>

  const resetForm = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { newPassword: '', confirmNewPassword: '' },
  })

  const submitEmail = async (values: EmailValues) => {
    try {
      const challenge = await authService.forgotPassword(values.email)
      setStep({ name: 'otp', challenge })
    } catch (err) {
      toast.error(apiErrorMessage(err, t('auth.forgot.fail')))
    }
  }

  const verifyOtp = async (code: string) => {
    if (step.name !== 'otp') return
    const { otpToken } = await authService.verifyForgotPassword({
      otpToken: step.challenge.otpToken,
      code,
    })
    setStep({ name: 'password', otpToken })
  }

  const resendOtp = async () => {
    if (step.name !== 'otp') return { expiresIn: 0 }
    const next = await authService.resendOtp(step.challenge.otpToken)
    setStep({ name: 'otp', challenge: next })
    return { expiresIn: next.expiresIn }
  }

  const submitNewPassword = async (values: ResetValues) => {
    if (step.name !== 'password') return
    try {
      const result = await authService.resetPassword({
        otpToken: step.otpToken,
        newPassword: values.newPassword,
        confirmNewPassword: values.confirmNewPassword,
      })
      completeAuth(result)
      toast.success(t('auth.forgot.success'))
      navigate('/', { replace: true })
    } catch (err) {
      toast.error(apiErrorMessage(err, t('auth.forgot.resetFail')))
    }
  }

  return (
    <Card>
      <PageTitle title={t('auth.forgot.title')} />
      <CardHeader>
        <CardTitle className="text-xl">
          {step.name === 'password'
            ? t('auth.forgot.newPasswordTitle')
            : t('auth.forgot.title')}
        </CardTitle>
        <CardDescription>
          {step.name === 'email' && t('auth.forgot.desc')}
          {step.name === 'otp' && t('auth.otp.forgotDesc')}
          {step.name === 'password' && t('auth.forgot.newPasswordDesc')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {step.name === 'email' && (
          <Form {...emailForm}>
            <form
              onSubmit={emailForm.handleSubmit(submitEmail)}
              className="flex flex-col gap-4">
              <FormField
                control={emailForm.control}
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

              <Button
                type="submit"
                disabled={emailForm.formState.isSubmitting}
                className="mt-2">
                {emailForm.formState.isSubmitting && (
                  <Loader2 className="animate-spin" />
                )}
                {emailForm.formState.isSubmitting
                  ? t('auth.forgot.sending')
                  : t('auth.forgot.sendCode')}
              </Button>

              <p className="text-muted-foreground text-center text-sm">
                <Link
                  to="/login"
                  className="text-foreground underline-offset-4 hover:underline">
                  {t('auth.forgot.backToLogin')}
                </Link>
              </p>
            </form>
          </Form>
        )}

        {step.name === 'otp' && (
          <OtpStep
            key={step.challenge.otpToken}
            maskedIdentifier={step.challenge.maskedIdentifier}
            expiresIn={step.challenge.expiresIn}
            onSubmit={verifyOtp}
            onResend={resendOtp}
            onBack={() => setStep({ name: 'email' })}
          />
        )}

        {step.name === 'password' && (
          <Form {...resetForm}>
            <form
              onSubmit={resetForm.handleSubmit(submitNewPassword)}
              className="flex flex-col gap-4">
              <FormField
                control={resetForm.control}
                name="newPassword"
                render={({ field, fieldState }) => (
                  <FormItem>
                    <FormLabel>{t('auth.forgot.newPassword')}</FormLabel>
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
                control={resetForm.control}
                name="confirmNewPassword"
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
                disabled={resetForm.formState.isSubmitting}
                className="mt-2">
                {resetForm.formState.isSubmitting && (
                  <Loader2 className="animate-spin" />
                )}
                {resetForm.formState.isSubmitting
                  ? t('auth.forgot.resetting')
                  : t('auth.forgot.resetPassword')}
              </Button>
            </form>
          </Form>
        )}
      </CardContent>
    </Card>
  )
}
