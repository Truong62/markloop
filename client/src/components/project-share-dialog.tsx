import {
  ShareDialog,
  type ShareAdapter,
  type ShareMember,
} from '@/components/share-dialog'
import {
  projectService,
  type Project,
  type ProjectMemberRole,
} from '@/services/projectService'

export function ProjectShareDialog({
  project,
  isOwner,
  open,
  onOpenChange,
  onChanged,
}: {
  project: Project
  isOwner: boolean
  open: boolean
  onOpenChange: (v: boolean) => void
  onChanged: () => void | Promise<void>
}) {
  const members: ShareMember[] = [
    ...(project.owner
      ? [
          {
            id: 'owner',
            userId: project.owner.id,
            name: project.owner.name,
            email: project.owner.email ?? '',
            avatar: project.owner.avatar,
            role: 'OWNER' as const,
          },
        ]
      : []),
    ...project.members.map((m) => ({
      id: m.id,
      userId: m.userId,
      name: m.user.name,
      email: m.user.email ?? '',
      avatar: m.user.avatar,
      role: m.role,
    })),
  ]

  const adapter: ShareAdapter = {
    entityName: project.name,
    isOwner,
    members,
    loadPending: async () => {
      if (!isOwner) return []
      return projectService.pendingInvites(project.id)
    },
    inviteEmail: async (email, role) => {
      const res = await projectService.inviteMember(project.id, {
        email,
        role: role as ProjectMemberRole,
      })
      await onChanged()
      return { added: !!res.member, pending: !!res.invite }
    },
    createLink: async () => {
      const link = await projectService.createLink(project.id, 'COMMENTER')
      return link.url
    },
    changeRole: async (userId, role) => {
      await projectService.updateMemberRole(
        project.id,
        userId,
        role as ProjectMemberRole,
      )
      await onChanged()
    },
    removeMember: async (userId) => {
      await projectService.removeMember(project.id, userId)
      await onChanged()
    },
  }

  return (
    <ShareDialog adapter={adapter} open={open} onOpenChange={onOpenChange} />
  )
}
