import { ShareDialog, type ShareAdapter } from '@/components/share-dialog'
import {
  workspaceService,
  type InvitableRole,
  type Workspace,
} from '@/services/workspaceService'

export function WorkspaceShareDialog({
  workspace,
  isOwner,
  open,
  onOpenChange,
  onChanged,
}: {
  workspace: Workspace
  isOwner: boolean
  open: boolean
  onOpenChange: (v: boolean) => void
  onChanged: () => void | Promise<void>
}) {
  const adapter: ShareAdapter = {
    entityName: workspace.name,
    isOwner,
    members: workspace.members.map((m) => ({
      id: m.id,
      userId: m.userId,
      name: m.user.name,
      email: m.user.email,
      avatar: m.user.avatar,
      role: m.role,
    })),
    loadPending: async () => {
      if (!isOwner) return []
      return workspaceService.pendingInvites(workspace.id)
    },
    inviteEmail: async (email, role) => {
      const res = await workspaceService.inviteMember(workspace.id, {
        email,
        role,
      })
      await onChanged()
      return { added: !!res.member, pending: !!res.invite }
    },
    createLink: async () => {
      const link = await workspaceService.createLink(workspace.id, 'COMMENTER')
      return link.url
    },
    changeRole: async (userId, role) => {
      await workspaceService.updateMemberRole(
        workspace.id,
        userId,
        role as InvitableRole,
      )
      await onChanged()
    },
    removeMember: async (userId) => {
      await workspaceService.removeMember(workspace.id, userId)
      await onChanged()
    },
  }

  return (
    <ShareDialog adapter={adapter} open={open} onOpenChange={onOpenChange} />
  )
}
