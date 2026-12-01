import { ConfirmDialog } from '@/components/confirm-dialog'
import { MemberRow } from '@/components/member-row'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { apiErrorMessage } from '@/lib/utils'
import {
  workspaceService,
  type InvitableRole,
  type Workspace,
  type WorkspaceMember,
} from '@/services/workspaceService'
import { LogOut, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { InviteMemberDialog } from './invite-member-dialog'

export function MembersSection({
  workspace,
  isOwner,
  currentUserId,
  onChanged,
}: {
  workspace: Workspace
  isOwner: boolean
  currentUserId?: string
  onChanged: () => void | Promise<void>
}) {
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteKey, setInviteKey] = useState(0)
  const [transferTarget, setTransferTarget] = useState<WorkspaceMember | null>(
    null,
  )
  const [leaveOpen, setLeaveOpen] = useState(false)
  const { t } = useTranslation()
  const navigate = useNavigate()

  const onRoleChange = async (memberUserId: string, role: InvitableRole) => {
    try {
      await workspaceService.updateMemberRole(workspace.id, memberUserId, role)
      toast.success(t('projectDetail.members.toastRole'))
      await onChanged()
    } catch (err) {
      toast.error(
        apiErrorMessage(err, t('projectDetail.members.toastRoleFail')),
      )
    }
  }

  const onRemove = async (memberUserId: string) => {
    try {
      await workspaceService.removeMember(workspace.id, memberUserId)
      toast.success(t('projectDetail.members.toastRemoved'))
      await onChanged()
    } catch (err) {
      toast.error(
        apiErrorMessage(err, t('projectDetail.members.toastRemoveFail')),
      )
    }
  }

  const onTransfer = async () => {
    if (!transferTarget) return
    try {
      await workspaceService.transferOwnership(
        workspace.id,
        transferTarget.userId,
      )
      toast.success(t('workspaceDetail.transferOwnership.toast'))
      await onChanged()
    } catch (err) {
      toast.error(
        apiErrorMessage(err, t('workspaceDetail.transferOwnership.toastFail')),
      )
    }
  }

  const onLeave = async () => {
    try {
      await workspaceService.leave(workspace.id)
      toast.success(t('workspaceDetail.leave.toast'))
      await navigate('/workspaces')
    } catch (err) {
      toast.error(apiErrorMessage(err, t('workspaceDetail.leave.toastFail')))
    }
  }

  return (
    <Card className="max-w-2xl gap-4 p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium">
            {t('workspaceDetail.membersTitle')}
          </p>
          <p className="text-muted-foreground text-xs">
            {t('workspaceDetail.membersDesc')}
          </p>
        </div>
        {isOwner ? (
          <Button
            size="sm"
            onClick={() => {
              setInviteKey((k) => k + 1)
              setInviteOpen(true)
            }}>
            <UserPlus />
            {t('projectDetail.settings.invite')}
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setLeaveOpen(true)}>
            <LogOut />
            {t('workspaceDetail.leave.action')}
          </Button>
        )}
      </div>

      <div className="flex flex-col">
        {workspace.members.map((m, i) => (
          <div key={m.id}>
            {i > 0 && <Separator />}
            <MemberRow
              name={m.user.name}
              email={m.user.email}
              avatar={m.user.avatar}
              role={m.role}
              isYou={m.userId === currentUserId}
              canManage={isOwner}
              onRoleChange={(role) => void onRoleChange(m.userId, role)}
              onRemove={() => void onRemove(m.userId)}
              onTransfer={isOwner ? () => setTransferTarget(m) : undefined}
              transferTitle={t('workspaceDetail.transferOwnership.action')}
            />
          </div>
        ))}
      </div>

      <p className="text-muted-foreground text-[11px] leading-relaxed">
        {t('projectDetail.settings.roleHelp')}
      </p>

      <InviteMemberDialog
        key={inviteKey}
        workspaceId={workspace.id}
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        onInvited={onChanged}
      />

      <ConfirmDialog
        open={!!transferTarget}
        onOpenChange={(v) => {
          if (!v) setTransferTarget(null)
        }}
        title={t('workspaceDetail.transferOwnership.confirmTitle')}
        description={t('workspaceDetail.transferOwnership.confirmDesc', {
          name: transferTarget?.user.name ?? '',
        })}
        confirmLabel={t('workspaceDetail.transferOwnership.confirm')}
        onConfirm={onTransfer}
      />

      <ConfirmDialog
        open={leaveOpen}
        onOpenChange={setLeaveOpen}
        title={t('workspaceDetail.leave.confirmTitle')}
        description={t('workspaceDetail.leave.confirmDesc', {
          name: workspace.name,
        })}
        confirmLabel={t('workspaceDetail.leave.confirm')}
        onConfirm={onLeave}
      />
    </Card>
  )
}
