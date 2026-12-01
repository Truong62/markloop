import { OtpInput } from '@/components/otp-input'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { apiErrorMessage } from '@/lib/utils'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

const OTP_LENGTH = 6

interface TotpStepProps {
  onSubmit: (payload: {
    totpCode?: string
    recoveryCode?: string
  }) => Promise<void>
  onBack?: () => void
}

export function TotpStep({ onSubmit, onBack }: TotpStepProps) {
  const { t } = useTranslation()
  const [useRecovery, setUseRecovery] = useState(false)
  const [code, setCode] = useState('')
  const [recoveryCode, setRecoveryCode] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSubmit = useRecovery
    ? recoveryCode.trim().length > 0
    : code.length === OTP_LENGTH

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!canSubmit || isSubmitting) return
    setIsSubmitting(true)
    try {
      await onSubmit(
        useRecovery
          ? { recoveryCode: recoveryCode.trim() }
          : { totpCode: code },
      )
    } catch (err) {
      setError(apiErrorMessage(err, t('auth.totp.verifyFail')))
      setCode('')
      setRecoveryCode('')
    } finally {
      setIsSubmitting(false)
    }
  }

  const switchMode = () => {
    setUseRecovery((v) => !v)
    setCode('')
    setRecoveryCode('')
    setError(null)
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        {useRecovery ? t('auth.totp.recoveryHint') : t('auth.totp.hint')}
      </p>

      {useRecovery ? (
        <Input
          value={recoveryCode}
          onChange={(e) => {
            setRecoveryCode(e.target.value)
            if (error) setError(null)
          }}
          placeholder={t('auth.totp.recoveryPlaceholder')}
          autoComplete="one-time-code"
          autoFocus
          disabled={isSubmitting}
        />
      ) : (
        <OtpInput
          value={code}
          onChange={(v) => {
            setCode(v)
            if (error) setError(null)
          }}
          disabled={isSubmitting}
          autoFocus
        />
      )}

      {error && <p className="text-destructive text-center text-xs">{error}</p>}

      <Button type="submit" disabled={!canSubmit || isSubmitting}>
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
          onClick={switchMode}
          disabled={isSubmitting}>
          {useRecovery ? t('auth.totp.useApp') : t('auth.totp.useRecovery')}
        </Button>
      </div>
    </form>
  )
}
