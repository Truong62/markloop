import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { apiErrorMessage } from '@/lib/utils'
import {
  workspaceService,
  type InvitableRole,
} from '@/services/workspaceService'
import { Loader2, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

export function InviteMemberDialog({
  workspaceId,
  open,
  onOpenChange,
  onInvited,
}: {
  workspaceId: string
  open: boolean
  onOpenChange: (v: boolean) => void
  onInvited: () => void | Promise<void>
}) {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<InvitableRole>('EDITOR')
  const [submitting, setSubmitting] = useState(false)
  const { t } = useTranslation()

  const submit = async () => {
    if (!email.trim()) {
      toast.error(t('projectDetail.invite.toastNeedEmail'))
      return
    }
    setSubmitting(true)
    try {
      await workspaceService.inviteMember(workspaceId, {
        email: email.trim(),
        role,
      })
      toast.success(t('projectDetail.invite.toastInvited'))
      onOpenChange(false)
      await onInvited()
    } catch (err) {
      toast.error(
        apiErrorMessage(err, t('projectDetail.invite.toastInviteFail')),
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('projectDetail.invite.title')}</DialogTitle>
          <DialogDescription>
            {t('projectDetail.invite.desc')}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="invite-email">
              {t('projectDetail.invite.email')}
            </Label>
            <Input
              id="invite-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="user@team.io"
            />
          </div>
          <div className="grid gap-1.5">
            <Label>{t('projectDetail.invite.role')}</Label>
            <Select
              value={role}
              onValueChange={(v) => setRole(v as InvitableRole)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="EDITOR">
                  {t('projectDetail.invite.roleEditor')}
                </SelectItem>
                <SelectItem value="COMMENTER">
                  {t('projectDetail.invite.roleCommenter')}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={submitting}>
            {submitting ? <Loader2 className="animate-spin" /> : <UserPlus />}
            {t('projectDetail.invite.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
