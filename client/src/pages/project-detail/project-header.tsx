import { MemberPill } from '@/components/member-pill'
import { ProjectShareDialog } from '@/components/project-share-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { Project, ProjectSourceType } from '@/services/projectService'
import type { PresenceUser } from '@/services/realtimeEvents'
import {
  ArrowLeft,
  Code2,
  ExternalLink,
  Globe,
  Lock,
  Sparkles,
  Unlock,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

const SOURCE_ICON: Record<ProjectSourceType, React.ElementType> = {
  URL: Globe,
  HTML: Code2,
  AI: Sparkles,
}

export function ProjectHeader({
  project,
  others,
  isOwner,
  onChanged,
}: {
  project: Project
  others: PresenceUser[]
  isOwner: boolean
  onChanged: () => void | Promise<void>
}) {
  const { t } = useTranslation()
  const SourceIcon = SOURCE_ICON[project.sourceType]
  const [shareOpen, setShareOpen] = useState(false)

  const members = [
    ...(project.owner
      ? [
          {
            id: project.owner.id,
            name: project.owner.name,
            avatar: project.owner.avatar,
          },
        ]
      : []),
    ...project.members.map((m) => ({
      id: m.userId,
      name: m.user.name,
      avatar: m.user.avatar,
    })),
  ]

  return (
    <div className="flex flex-col gap-4">
      <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
        <Link to="/">
          <ArrowLeft />
          {t('projectDetail.backToProjects')}
        </Link>
      </Button>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-heading text-2xl font-semibold tracking-tight">
                {project.name}
              </h1>
              {project.workspace && (
                <Badge variant="brand">{project.workspace.name}</Badge>
              )}
            </div>
            <div className="text-muted-foreground mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <span className="font-mono">/{project.slug}</span>
              <span>·</span>
              <span className="flex items-center gap-1">
                <SourceIcon className="size-3" />
                {t(`source.${project.sourceType.toLowerCase()}`)}
              </span>
              <span>·</span>
              <span className="flex items-center gap-1">
                {project.visibility === 'PUBLIC' ? (
                  <Unlock className="size-3" />
                ) : (
                  <Lock className="size-3" />
                )}
                {project.visibility === 'PUBLIC'
                  ? t('visibility.public')
                  : t('visibility.private')}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <MemberPill
            members={members}
            onlineIds={
              new Set(
                others
                  .map((o) => o.userId)
                  .filter((id): id is string => Boolean(id)),
              )
            }
            onClick={() => setShareOpen(true)}
          />
          <Button asChild>
            <Link to={`/p/${project.slug}`} target="_blank">
              <ExternalLink />
              {t('projectDetail.viewPrototype')}
            </Link>
          </Button>
        </div>
      </div>

      <ProjectShareDialog
        project={project}
        isOwner={isOwner}
        open={shareOpen}
        onOpenChange={setShareOpen}
        onChanged={onChanged}
      />
    </div>
  )
}
