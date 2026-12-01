import { OtpInput } from '@/components/otp-input'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { queryKeys } from '@/lib/query-keys'
import { apiErrorMessage, cn } from '@/lib/utils'
import {
  authService,
  type TwoFactorSetupResponse,
} from '@/services/authService'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Download, Loader2, ShieldCheck } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

const OTP_LENGTH = 6

type Panel = 'none' | 'enable' | 'disable' | 'regenerate'

// Smoothly reveals its content on mount: animates height (grid-rows 0fr→1fr via @starting-style) + fades in.
function Expand({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-rows-[1fr] transition-[grid-template-rows] duration-300 ease-out starting:grid-rows-[0fr]">
      <div className="animate-in fade-in-0 min-h-0 overflow-hidden duration-300">
        {children}
      </div>
    </div>
  )
}

function RecoveryCodes({ codes }: { codes: string[] }) {
  const { t } = useTranslation()

  const copy = () => {
    void navigator.clipboard.writeText(codes.join('\n'))
    toast.success(t('settings.twoFactor.copied'))
  }

  const download = () => {
    const blob = new Blob([codes.join('\n')], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'markloop-recovery-codes.txt'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-sm font-medium">
          {t('settings.twoFactor.recoveryTitle')}
        </p>
        <p className="text-muted-foreground text-xs">
          {t('settings.twoFactor.recoveryWarn')}
        </p>
      </div>
      <div className="bg-muted grid grid-cols-2 gap-2 rounded-md p-3 font-mono text-sm">
        {codes.map((code) => (
          <span key={code} className="text-center">
            {code}
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={copy}>
          <Copy className="size-3.5" />
          {t('settings.twoFactor.copy')}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={download}>
          <Download className="size-3.5" />
          {t('settings.twoFactor.download')}
        </Button>
      </div>
    </div>
  )
}

export function TwoFactorCard() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  const { data: enabled = null } = useQuery({
    queryKey: queryKeys.twoFactor(),
    queryFn: () =>
      authService
        .getMe()
        .then((me) => me.twoFactorEnabled)
        .catch(() => false),
    retry: false,
  })

  const [panel, setPanel] = useState<Panel>('none')
  const [setup, setSetup] = useState<TwoFactorSetupResponse | null>(null)
  const [codes, setCodes] = useState<string[] | null>(null)
  const [code, setCode] = useState('')
  const [recoveryCode, setRecoveryCode] = useState('')
  const [useRecovery, setUseRecovery] = useState(false)
  const [loading, setLoading] = useState(false)

  const reset = () => {
    setPanel('none')
    setSetup(null)
    setCodes(null)
    setCode('')
    setRecoveryCode('')
    setUseRecovery(false)
  }

  const refresh = () => {
    reset()
    void queryClient.invalidateQueries({ queryKey: queryKeys.twoFactor() })
  }

  const fail = (err: unknown) =>
    toast.error(apiErrorMessage(err, t('settings.twoFactor.toastFail')))

  const startEnable = async () => {
    setPanel('enable')
    setSetup(null)
    setCode('')
    setLoading(true)
    try {
      setSetup(await authService.setupTwoFactor())
    } catch (err) {
      fail(err)
      setPanel('none')
    } finally {
      setLoading(false)
    }
  }

  const confirmEnable = async () => {
    if (!setup || code.length !== OTP_LENGTH) return
    setLoading(true)
    try {
      const res = await authService.confirmTwoFactor({
        secret: setup.secret,
        totpCode: code,
      })
      setCodes(res.recoveryCodes)
      setSetup(null)
      setCode('')
      toast.success(t('settings.twoFactor.toastEnabled'))
    } catch (err) {
      fail(err)
    } finally {
      setLoading(false)
    }
  }

  const submitDisable = async () => {
    setLoading(true)
    try {
      await authService.disableTwoFactor(
        useRecovery ? { recoveryCode: recoveryCode.trim() } : { totpCode: code },
      )
      toast.success(t('settings.twoFactor.toastDisabled'))
      refresh()
    } catch (err) {
      fail(err)
    } finally {
      setLoading(false)
    }
  }

  const submitRegenerate = async () => {
    if (code.length !== OTP_LENGTH) return
    setLoading(true)
    try {
      const res = await authService.regenerateRecoveryCodes({ totpCode: code })
      setCodes(res.recoveryCodes)
      setCode('')
      toast.success(t('settings.twoFactor.toastRegenerated'))
    } catch (err) {
      fail(err)
    } finally {
      setLoading(false)
    }
  }

  const disableCanSubmit = useRecovery
    ? recoveryCode.trim().length > 0
    : code.length === OTP_LENGTH

  return (
    <Card className="max-w-xl gap-4 p-5">
      <div className="flex items-center gap-2">
        <ShieldCheck
          className={cn(
            'size-4',
            enabled
              ? 'text-green-600 dark:text-green-400'
              : 'text-muted-foreground',
          )}
        />
        <div className="flex-1">
          <p className="text-sm font-medium">{t('settings.twoFactor.title')}</p>
          <p className="text-muted-foreground text-xs">
            {t('settings.twoFactor.desc')}
          </p>
        </div>
        {enabled && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-green-500/10 px-2.5 py-1 text-xs font-medium text-green-600 dark:bg-green-500/15 dark:text-green-400">
            <span className="size-1.5 rounded-full bg-green-500" />
            {t('settings.twoFactor.statusOn')}
          </span>
        )}
      </div>
      <Separator />

      {enabled === null ? (
        <Loader2 className="text-muted-foreground size-4 animate-spin" />
      ) : codes ? (
        // Shown once after enabling or regenerating.
        <Expand>
          <div className="flex flex-col gap-4">
            <RecoveryCodes codes={codes} />
            <Button className="w-fit" onClick={refresh}>
              {t('settings.twoFactor.done')}
            </Button>
          </div>
        </Expand>
      ) : !enabled && panel === 'enable' ? (
        <Expand>
          <div className="flex flex-col items-center gap-4">
            <p className="text-muted-foreground text-center text-sm">
              {t('settings.twoFactor.enableDesc')}
            </p>
            {loading && !setup ? (
              <Loader2 className="text-muted-foreground my-6 size-5 animate-spin" />
            ) : (
              setup && (
                <>
                  <div className="rounded-xl border border-black/10 bg-white p-4 shadow-md">
                    <QRCodeSVG value={setup.uri} size={200} level="M" />
                  </div>
                  <p className="text-muted-foreground text-center text-xs">
                    {t('settings.twoFactor.secretHint')}
                    <br />
                    <code className="text-foreground bg-muted mt-1 inline-block rounded px-1.5 py-0.5 break-all">
                      {setup.secret}
                    </code>
                  </p>
                  <p className="text-center text-sm">
                    {t('settings.twoFactor.enterCode')}
                  </p>
                  <OtpInput value={code} onChange={setCode} autoFocus />
                  <div className="flex gap-2">
                    <Button variant="ghost" onClick={reset} disabled={loading}>
                      {t('settings.twoFactor.cancel')}
                    </Button>
                    <Button
                      onClick={() => void confirmEnable()}
                      disabled={code.length !== OTP_LENGTH || loading}>
                      {loading && <Loader2 className="animate-spin" />}
                      {t('settings.twoFactor.verifyEnable')}
                    </Button>
                  </div>
                </>
              )
            )}
          </div>
        </Expand>
      ) : !enabled ? (
        <div className="flex flex-col gap-3">
          <p className="text-muted-foreground text-sm">
            {t('settings.twoFactor.disabledHint')}
          </p>
          <Button size="sm" className="w-fit" onClick={() => void startEnable()}>
            {t('settings.twoFactor.enable')}
          </Button>
        </div>
      ) : panel === 'disable' ? (
        <Expand>
          <div className="flex flex-col gap-3">
            <p className="text-sm">{t('settings.twoFactor.disableDesc')}</p>
            {useRecovery ? (
              <Input
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value)}
                placeholder={t('auth.totp.recoveryPlaceholder')}
                autoFocus
              />
            ) : (
              <OtpInput value={code} onChange={setCode} autoFocus />
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-fit"
              onClick={() => {
                setUseRecovery((v) => !v)
                setCode('')
                setRecoveryCode('')
              }}>
              {useRecovery ? t('auth.totp.useApp') : t('auth.totp.useRecovery')}
            </Button>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={reset} disabled={loading}>
                {t('settings.twoFactor.cancel')}
              </Button>
              <Button
                variant="destructive"
                onClick={() => void submitDisable()}
                disabled={!disableCanSubmit || loading}>
                {loading && <Loader2 className="animate-spin" />}
                {t('settings.twoFactor.confirmDisable')}
              </Button>
            </div>
          </div>
        </Expand>
      ) : panel === 'regenerate' ? (
        <Expand>
          <div className="flex flex-col gap-3">
            <p className="text-sm">{t('settings.twoFactor.regenerateDesc')}</p>
            <OtpInput value={code} onChange={setCode} autoFocus />
            <div className="flex gap-2">
              <Button variant="ghost" onClick={reset} disabled={loading}>
                {t('settings.twoFactor.cancel')}
              </Button>
              <Button
                onClick={() => void submitRegenerate()}
                disabled={code.length !== OTP_LENGTH || loading}>
                {loading && <Loader2 className="animate-spin" />}
                {t('settings.twoFactor.confirm')}
              </Button>
            </div>
          </div>
        </Expand>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-muted-foreground text-sm">
            {t('settings.twoFactor.enabled')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="ghost"
              className="w-fit"
              onClick={() => {
                setCode('')
                setPanel('regenerate')
              }}>
              {t('settings.twoFactor.regenerate')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive w-fit"
              onClick={() => {
                setCode('')
                setRecoveryCode('')
                setUseRecovery(false)
                setPanel('disable')
              }}>
              {t('settings.twoFactor.disable')}
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}
