import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { UserAvatar } from '@/components/user-avatar'
import { apiErrorMessage } from '@/lib/utils'
import { Link as LinkIcon, Loader2, Mail, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

export type ShareRole = 'OWNER' | 'EDITOR' | 'COMMENTER'
export type ShareInvitableRole = 'EDITOR' | 'COMMENTER'

export interface ShareMember {
  id: string
  userId: string
  name: string
  email: string
  avatar?: string | null
  role: ShareRole
}

export interface SharePendingInvite {
  id: string
  email: string | null
  role: string
  token: string
}

export interface ShareAdapter {
  entityName: string
  isOwner: boolean
  members: ShareMember[]
  loadPending: () => Promise<SharePendingInvite[]>
  inviteEmail: (
    email: string,
    role: ShareInvitableRole,
  ) => Promise<{ added: boolean; pending: boolean }>
  createLink: () => Promise<string>
  changeRole: (userId: string, role: ShareInvitableRole) => Promise<void>
  removeMember: (userId: string) => Promise<void>
}

function roleLabelKey(role: ShareRole) {
  return role === 'OWNER'
    ? 'share.roleOwner'
    : role === 'EDITOR'
      ? 'share.roleEdit'
      : 'share.roleView'
}

export function ShareDialog({
  adapter,
  open,
  onOpenChange,
}: {
  adapter: ShareAdapter
  open: boolean
  onOpenChange: (v: boolean) => void
}) {
  const { t } = useTranslation()
  const { entityName, isOwner, members } = adapter
  const [emails, setEmails] = useState('')
  const [inviteRole, setInviteRole] = useState<ShareInvitableRole>('COMMENTER')
  const [busy, setBusy] = useState(false)
  const [copying, setCopying] = useState(false)
  const [pending, setPending] = useState<SharePendingInvite[]>([])

  useEffect(() => {
    if (!open || !isOwner) return
    let active = true
    adapter
      .loadPending()
      .then((d) => {
        if (active) setPending(d)
      })
      .catch(() => {})
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isOwner, entityName])

  const refreshPending = async () => {
    try {
      setPending(await adapter.loadPending())
    } catch {
      // ignore
    }
  }

  const invite = async () => {
    const list = emails
      .split(',')
      .map((e) => e.trim())
      .filter(Boolean)
    if (!list.length || busy) return
    setBusy(true)
    let added = 0
    let invited = 0
    const errors: string[] = []
    for (const email of list) {
      try {
        const res = await adapter.inviteEmail(email, inviteRole)
        if (res.added) added++
        if (res.pending) invited++
      } catch (err) {
        errors.push(apiErrorMessage(err, email))
      }
    }
    setBusy(false)
    setEmails('')
    if (added || invited)
      toast.success(t('share.inviteResult', { added, invited }))
    if (errors.length) toast.error(errors.join(' · '))
    await refreshPending()
  }

  const changeRole = async (userId: string, role: ShareInvitableRole) => {
    try {
      await adapter.changeRole(userId, role)
    } catch (err) {
      toast.error(apiErrorMessage(err, t('share.roleFail')))
    }
  }

  const removeMember = async (userId: string) => {
    try {
      await adapter.removeMember(userId)
    } catch (err) {
      toast.error(apiErrorMessage(err, t('share.removeFail')))
    }
  }

  const copyJoinLink = async () => {
    setCopying(true)
    try {
      const url = await adapter.createLink()
      await navigator.clipboard.writeText(url)
      toast.success(t('share.copied'))
    } catch (err) {
      toast.error(apiErrorMessage(err, t('share.copyFail')))
    } finally {
      setCopying(false)
    }
  }

  const copyInvite = async (token: string) => {
    await navigator.clipboard.writeText(
      `${window.location.origin}/invite/${token}`,
    )
    toast.success(t('share.inviteCopied'))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="border-b px-5 py-4">
          <DialogTitle className="truncate">
            {t('share.title', { name: entityName })}
          </DialogTitle>
          <DialogDescription>{t('share.desc')}</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {isOwner && (
            <div className="flex gap-2">
              <Input
                className="flex-1"
                placeholder={t('share.emailPlaceholder')}
                value={emails}
                onChange={(e) => setEmails(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void invite()
                }}
              />
              <Select
                value={inviteRole}
                onValueChange={(v) => setInviteRole(v as ShareInvitableRole)}>
                <SelectTrigger className="w-[130px] shrink-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="COMMENTER">
                    {t('share.roleView')}
                  </SelectItem>
                  <SelectItem value="EDITOR">{t('share.roleEdit')}</SelectItem>
                </SelectContent>
              </Select>
              <Button
                className="shrink-0"
                onClick={() => void invite()}
                disabled={busy || !emails.trim()}>
                {busy ? <Loader2 className="animate-spin" /> : null}
                {t('share.invite')}
              </Button>
            </div>
          )}

          {isOwner && (
            <div className="bg-muted/40 flex items-center gap-3 rounded-lg border px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-sm font-medium">
                  <LinkIcon className="size-3.5" />
                  {t('share.joinLink')}
                </p>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  {t('share.joinLinkDesc', { role: t('share.roleView') })}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => void copyJoinLink()}
                disabled={copying}>
                {copying ? <Loader2 className="animate-spin" /> : null}
                {t('share.copyLink')}
              </Button>
            </div>
          )}

          <div>
            <p className="text-muted-foreground mb-2 text-xs font-medium">
              {t('share.members', { count: members.length })}
            </p>
            <div className="space-y-1">
              {members.map((m) => (
                <div key={m.id} className="flex items-center gap-2 py-1">
                  <UserAvatar name={m.name} src={m.avatar} className="size-7" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{m.name}</p>
                    <p className="text-muted-foreground truncate text-xs">
                      {m.email}
                    </p>
                  </div>
                  {isOwner && m.role !== 'OWNER' ? (
                    <Select
                      value={m.role}
                      onValueChange={(v) =>
                        void changeRole(m.userId, v as ShareInvitableRole)
                      }>
                      <SelectTrigger size="sm" className="w-[120px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="COMMENTER">
                          {t('share.roleView')}
                        </SelectItem>
                        <SelectItem value="EDITOR">
                          {t('share.roleEdit')}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  ) : (
                    <span className="text-muted-foreground text-xs">
                      {t(roleLabelKey(m.role))}
                    </span>
                  )}
                  {isOwner && m.role !== 'OWNER' && (
                    <button
                      onClick={() => void removeMember(m.userId)}
                      className="text-muted-foreground hover:text-destructive shrink-0"
                      aria-label={t('share.remove')}>
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>
              ))}

              {pending.map((inv) => (
                <div key={inv.id} className="flex items-center gap-2 py-1">
                  <span className="bg-muted text-muted-foreground grid size-7 shrink-0 place-items-center rounded-full">
                    <Mail className="size-3.5" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {inv.email}
                    <span className="text-muted-foreground">
                      {' '}
                      · {t('share.pending')}
                    </span>
                  </span>
                  <button
                    onClick={() => void copyInvite(inv.token)}
                    className="text-muted-foreground hover:text-foreground inline-flex shrink-0 items-center gap-1 text-xs font-medium">
                    <LinkIcon className="size-3" />
                    {t('share.copyLink')}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
