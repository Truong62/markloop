import { BillingPanel } from '@/components/billing-panel'
import { PageTitle } from '@/components/page-title'
import { SaveBar } from '@/components/save-bar'
import { TwoFactorCard } from '@/components/two-factor-card'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { UserAvatar } from '@/components/user-avatar'
import { useAuth } from '@/contexts/auth-context'
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard'
import { isStrongPassword } from '@/lib/password'
import { queryKeys } from '@/lib/query-keys'
import { apiErrorMessage } from '@/lib/utils'
import { authService } from '@/services/authService'
import { uploadService } from '@/services/uploadService'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CreditCard, Eye, EyeOff, KeyRound, Loader2, User } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'

function PasswordInput({
  id,
  value,
  onChange,
}: {
  id: string
  value: string
  onChange: (value: string) => void
}) {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <Input
        id={id}
        type={visible ? 'text' : 'password'}
        autoComplete="new-password"
        className="pr-9"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setVisible((v) => !v)}
        aria-label={
          visible ? t('settings.password.hide') : t('settings.password.show')
        }
        className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer transition-colors">
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  )
}

function ChangePasswordCard() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [saving, setSaving] = useState(false)

  const { data: hasPassword = null } = useQuery({
    queryKey: queryKeys.hasPassword(),
    // On error, assume a password exists (safer to show the change-password form).
    queryFn: () =>
      authService
        .getMe()
        .then((me) => me.hasPassword)
        .catch(() => true),
    retry: false,
  })

  const tooWeak = newPassword.length > 0 && !isStrongPassword(newPassword)
  const sameAsCurrent =
    hasPassword === true &&
    newPassword.length > 0 &&
    newPassword === currentPassword
  const canSubmit =
    !saving &&
    hasPassword !== null &&
    isStrongPassword(newPassword) &&
    !sameAsCurrent &&
    (!hasPassword || currentPassword.length > 0)

  const submit = async () => {
    setSaving(true)
    try {
      await authService.changePassword({
        currentPassword: hasPassword ? currentPassword : undefined,
        newPassword,
      })
      toast.success(t('settings.password.toastChanged'))
      queryClient.setQueryData(queryKeys.hasPassword(), true)
      setCurrentPassword('')
      setNewPassword('')
    } catch (err) {
      toast.error(apiErrorMessage(err, t('settings.password.toastFail')))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="max-w-xl gap-4 p-5">
      <div className="flex items-center gap-2">
        <KeyRound className="text-muted-foreground size-4" />
        <div>
          <p className="text-sm font-medium">
            {hasPassword === false
              ? t('settings.password.setTitle')
              : t('settings.password.title')}
          </p>
          <p className="text-muted-foreground text-xs">
            {t('settings.password.desc')}
          </p>
        </div>
      </div>
      <Separator />
      {hasPassword === null ? (
        <Loader2 className="text-muted-foreground size-4 animate-spin" />
      ) : (
        <>
          {hasPassword && (
            <div className="grid gap-1.5">
              <Label htmlFor="current-password">
                {t('settings.password.current')}
              </Label>
              <PasswordInput
                id="current-password"
                value={currentPassword}
                onChange={setCurrentPassword}
              />
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="new-password">{t('settings.password.new')}</Label>
            <PasswordInput
              id="new-password"
              value={newPassword}
              onChange={setNewPassword}
            />
            {tooWeak && (
              <p className="text-destructive text-xs">
                {t('settings.password.tooWeak')}
              </p>
            )}
            {sameAsCurrent && (
              <p className="text-destructive text-xs">
                {t('settings.password.sameAsCurrent')}
              </p>
            )}
          </div>
          <Button
            className="w-fit"
            disabled={!canSubmit}
            onClick={() => void submit()}>
            {saving && <Loader2 className="animate-spin" />}
            {hasPassword
              ? t('settings.password.submit')
              : t('settings.password.submitSet')}
          </Button>
        </>
      )}
    </Card>
  )
}

export default function Settings() {
  const { user, updateProfile } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [name, setName] = useState(user?.name ?? '')
  const [saving, setSaving] = useState(false)

  const [searchParams, setSearchParams] = useSearchParams()
  const tab = searchParams.get('tab') ?? 'account'

  // MCP moved to its own page (/mcp) — redirect the legacy ?tab=mcp link.
  useEffect(() => {
    if (searchParams.get('tab') === 'mcp')
      void navigate('/mcp', { replace: true })
  }, [searchParams, navigate])

  const setTab = useCallback(
    (next: string) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev)
          if (next === 'account') params.delete('tab')
          else params.set('tab', next)
          return params
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  useEffect(() => {
    if (searchParams.get('checkout') === 'success') {
      toast.success(t('billing.tab.checkoutSuccess'))
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev)
          params.delete('checkout')
          return params
        },
        { replace: true },
      )
    }
  }, [searchParams, setSearchParams, t])

  const dirty = name.trim() !== (user?.name ?? '') && name.trim().length > 0
  const guard = useUnsavedGuard(dirty)

  const discard = () => setName(user?.name ?? '')

  const saveProfile = async () => {
    setSaving(true)
    try {
      await updateProfile({ name: name.trim() })
      toast.success(t('settings.toastSaved'))
    } catch (err) {
      toast.error(apiErrorMessage(err, t('settings.toastSaveFail')))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-6 md:p-10">
      <PageTitle title={t('nav.settings')} />
      <SaveBar
        visible={dirty}
        saving={saving}
        shakeKey={guard.shakeKey}
        onSave={() => void saveProfile()}
        onDiscard={discard}
      />
      <header>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          {t('settings.title')}
        </h1>
        <p className="text-muted-foreground text-sm">
          {t('settings.subtitle')}
        </p>
      </header>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="account">
            <User />
            {t('settings.tabAccount')}
          </TabsTrigger>
          <TabsTrigger value="billing">
            <CreditCard />
            {t('settings.tabBilling')}
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="account"
          className="mt-5 grid items-start gap-5 lg:grid-cols-2">
          <div className="flex flex-col gap-5">
            <Card className="max-w-xl gap-4 p-5">
              <ProfileAvatar />
              <Separator />
              <div className="grid gap-1.5">
                <Label htmlFor="name">{t('settings.displayName')}</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="email">{t('settings.email')}</Label>
                <Input
                  id="email"
                  type="email"
                  value={user?.email ?? ''}
                  readOnly
                  className="text-muted-foreground"
                />
                <p className="text-muted-foreground text-xs">
                  {t('settings.emailLocked')}
                </p>
              </div>
            </Card>

            <ChangePasswordCard />
          </div>

          <TwoFactorCard />
        </TabsContent>

        <TabsContent value="billing" className="mt-5">
          <BillingPanel />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function ProfileAvatar() {
  const { user, updateProfile } = useAuth()
  const { t } = useTranslation()
  const avatarInputRef = useRef<HTMLInputElement>(null)
  const [pendingAvatar, setPendingAvatar] = useState<File | null>(null)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)

  const pickAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPendingAvatar(file)
    setAvatarPreview(URL.createObjectURL(file))
  }

  const cancelAvatar = () => {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview)
    setPendingAvatar(null)
    setAvatarPreview(null)
  }

  const uploadAvatar = async () => {
    if (!pendingAvatar) return
    setUploadingAvatar(true)
    try {
      const { key } = await uploadService.uploadFile(pendingAvatar, 'profile')
      await updateProfile({ avatar: key })
      cancelAvatar()
      toast.success(t('settings.avatarToastUpdated'))
    } catch (err) {
      toast.error(apiErrorMessage(err, t('settings.avatarToastFail')))
    } finally {
      setUploadingAvatar(false)
    }
  }

  return (
    <div className="flex items-center gap-3">
      <UserAvatar
        name={user?.name ?? 'U'}
        src={avatarPreview ?? user?.avatar}
        className="size-12"
      />
      <div className="flex flex-col gap-1.5">
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={pickAvatar}
        />
        {pendingAvatar ? (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              disabled={uploadingAvatar}
              onClick={() => void uploadAvatar()}>
              {uploadingAvatar && <Loader2 className="size-3.5 animate-spin" />}
              {t('settings.avatarUpload')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={uploadingAvatar}
              onClick={cancelAvatar}>
              {t('settings.avatarCancel')}
            </Button>
          </div>
        ) : (
          <Button
            size="sm"
            variant="outline"
            onClick={() => avatarInputRef.current?.click()}>
            {t('settings.avatarChange')}
          </Button>
        )}
        <p className="text-muted-foreground text-xs">
          {t('settings.avatarHint')}
        </p>
      </div>
    </div>
  )
}
