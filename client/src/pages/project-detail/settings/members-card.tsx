import { MemberRow } from '@/components/member-row'
import { ProjectShareDialog } from '@/components/project-share-dialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { apiErrorMessage } from '@/lib/utils'
import {
  projectService,
  type Project,
  type ProjectMemberRole,
} from '@/services/projectService'
import { UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

export function MembersCard({
  project,
  isOwner,
  currentUserId,
  onChanged,
}: {
  project: Project
  isOwner: boolean
  currentUserId?: string
  onChanged: () => void | Promise<void>
}) {
  const [inviteOpen, setInviteOpen] = useState(false)
  const { t } = useTranslation()

  const rows = useMemo(
    () => [
      ...(project.owner
        ? [
            {
              userId: project.owner.id,
              name: project.owner.name,
              email: project.owner.email,
              role: 'OWNER' as const,
            },
          ]
        : []),
      ...project.members.map((m) => ({
        userId: m.userId,
        name: m.user.name,
        email: m.user.email,
        role: m.role,
      })),
    ],
    [project],
  )

  const onRoleChange = async (userId: string, role: ProjectMemberRole) => {
    try {
      await projectService.updateMemberRole(project.id, userId, role)
      toast.success(t('projectDetail.members.toastRole'))
      await onChanged()
    } catch (err) {
      toast.error(
        apiErrorMessage(err, t('projectDetail.members.toastRoleFail')),
      )
    }
  }

  const onRemove = async (userId: string) => {
    try {
      await projectService.removeMember(project.id, userId)
      toast.success(t('projectDetail.members.toastRemoved'))
      await onChanged()
    } catch (err) {
      toast.error(
        apiErrorMessage(err, t('projectDetail.members.toastRemoveFail')),
      )
    }
  }

  return (
    <Card className="gap-4 p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium">
            {t('projectDetail.settings.membersTitle')}
          </p>
          <p className="text-muted-foreground text-xs">
            {t('projectDetail.settings.membersDesc')}
          </p>
        </div>
        {isOwner && (
          <Button size="sm" onClick={() => setInviteOpen(true)}>
            <UserPlus />
            {t('projectDetail.settings.invite')}
          </Button>
        )}
      </div>

      <div className="flex flex-col">
        {rows.map((m, i) => (
          <div key={m.userId}>
            {i > 0 && <Separator />}
            <MemberRow
              name={m.name}
              email={m.email ?? ''}
              role={m.role}
              isYou={m.userId === currentUserId}
              canManage={isOwner}
              onRoleChange={(role) => void onRoleChange(m.userId, role)}
              onRemove={() => void onRemove(m.userId)}
            />
          </div>
        ))}
      </div>

      <p className="text-muted-foreground text-[11px] leading-relaxed">
        {t('projectDetail.settings.roleHelp')}
      </p>

      <ProjectShareDialog
        project={project}
        isOwner={isOwner}
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        onChanged={onChanged}
      />
    </Card>
  )
}
