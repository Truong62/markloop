import { OtpInput } from '@/components/otp-input'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { apiErrorMessage } from '@/lib/utils'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

const RESEND_COOLDOWN_SECONDS = 60
const OTP_LENGTH = 6

interface OtpStepProps {
  maskedIdentifier: string
  expiresIn: number
  showTrustDevice?: boolean
  onSubmit: (code: string, trustDevice: boolean) => Promise<void>
  onResend: () => Promise<{ expiresIn: number }>
  onBack?: () => void
}

export function OtpStep({
  maskedIdentifier,
  expiresIn,
  showTrustDevice,
  onSubmit,
  onResend,
  onBack,
}: OtpStepProps) {
  const { t } = useTranslation()
  const [code, setCode] = useState('')
  const [trustDevice, setTrustDevice] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expiryLeft, setExpiryLeft] = useState(expiresIn)
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS)

  useEffect(() => {
    if (expiryLeft <= 0) return
    const timer = setTimeout(() => setExpiryLeft((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [expiryLeft])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (code.length !== OTP_LENGTH || isSubmitting) return
    setIsSubmitting(true)
    try {
      await onSubmit(code, trustDevice)
    } catch (err) {
      // Persistent inline error (not just a toast) so the reason survives after the fields clear.
      setError(apiErrorMessage(err, t('auth.otp.verifyFail')))
      setCode('')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleResend = async () => {
    setIsResending(true)
    try {
      const { expiresIn: nextExpiresIn } = await onResend()
      setExpiryLeft(nextExpiresIn)
      setCooldown(RESEND_COOLDOWN_SECONDS)
      setCode('')
      setError(null)
      toast.success(t('auth.otpSent'))
    } catch (err) {
      toast.error(apiErrorMessage(err, t('auth.otpFail')))
    } finally {
      setIsResending(false)
    }
  }

  const minutes = Math.floor(expiryLeft / 60)
  const seconds = (expiryLeft % 60).toString().padStart(2, '0')

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        {t('auth.otp.sentTo', { identifier: maskedIdentifier })}
      </p>

      <OtpInput
        value={code}
        onChange={(v) => {
          setCode(v)
          if (error) setError(null)
        }}
        disabled={isSubmitting}
        autoFocus
      />

      {error && <p className="text-destructive text-center text-xs">{error}</p>}

      <p className="text-muted-foreground text-center text-xs">
        {expiryLeft > 0
          ? t('auth.otp.expiresIn', { time: `${minutes}:${seconds}` })
          : t('auth.otp.expired')}
      </p>

      {showTrustDevice && (
        <div className="flex items-center gap-2">
          <Checkbox
            id="trust-device"
            checked={trustDevice}
            onCheckedChange={(checked) => setTrustDevice(checked === true)}
          />
          <Label
            htmlFor="trust-device"
            className="text-muted-foreground text-sm font-normal">
            {t('auth.otp.trustDevice')}
          </Label>
        </div>
      )}

      <Button
        type="submit"
        disabled={code.length !== OTP_LENGTH || isSubmitting}>
        {isSubmitting && <Loader2 className="animate-spin" />}
        {isSubmitting ? t('auth.otp.verifying') : t('auth.otp.verify')}
      </Button>

      <div className="flex items-center justify-between">
        {onBack ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onBack}
            disabled={isSubmitting}>
            <ArrowLeft />
            {t('auth.otp.back')}
          </Button>
        ) : (
          <span />
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void handleResend()}
          disabled={isResending || cooldown > 0}>
          {isResending && <Loader2 className="animate-spin" />}
          {cooldown > 0
            ? t('auth.resendIn', { s: cooldown })
            : t('auth.otp.resend')}
        </Button>
      </div>
    </form>
  )
}
