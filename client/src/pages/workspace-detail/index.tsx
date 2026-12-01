import { EmptyState } from '@/components/empty-state'
import { HeaderActions, HeaderTitle } from '@/components/header-slot'
import { LoadingState } from '@/components/loading-state'
import { MemberPill } from '@/components/member-pill'
import { PageTitle } from '@/components/page-title'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { WorkspaceShareDialog } from '@/components/workspace-share-dialog'
import { WorkspaceSwitcher } from '@/components/workspace-switcher'
import { useAuth } from '@/contexts/auth-context'
import { apiErrorMessage } from '@/lib/utils'
import {
  projectService,
  type Project,
  type ProjectSourceType,
} from '@/services/projectService'
import { workspaceService, type Workspace } from '@/services/workspaceService'
import { ArrowLeft, Building2, FolderPlus, Plus, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { CreateProjectDialog } from '../projects/create-project-dialog'
import { ProjectCard } from '../projects/project-card'
import { MembersSection } from './members-section'

export default function WorkspaceDetail() {
  const { id = '' } = useParams()
  const { user } = useAuth()
  const { t } = useTranslation()
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [allWorkspaces, setAllWorkspaces] = useState<Workspace[]>([])
  const [attachable, setAttachable] = useState<Project[]>([])
  const [shareOpen, setShareOpen] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [createSource, setCreateSource] = useState<ProjectSourceType>('URL')
  const [loading, setLoading] = useState(true)

  const loadWorkspace = async () => {
    setWorkspace(await workspaceService.getById(id))
  }

  const loadProjects = async () => {
    const { data } = await projectService.list({ workspaceId: id, limit: 100 })
    setProjects(data)
  }

  const loadAttachable = async () => {
    const { data } = await projectService.list({ limit: 100 })
    setAttachable(data.filter((p) => !p.workspaceId))
  }

  const loadAllWorkspaces = async () => {
    const { data } = await workspaceService.list({ limit: 100 })
    setAllWorkspaces(data)
  }

  const attachProject = async (projectId: string) => {
    try {
      await projectService.update(projectId, { workspaceId: id })
      toast.success(t('workspaceDetail.attachToast'))
      await Promise.all([loadProjects(), loadAttachable()])
    } catch (err) {
      toast.error(apiErrorMessage(err, t('workspaceDetail.attachFail')))
    }
  }

  useEffect(() => {
    void (async () => {
      setLoading(true)
      try {
        await Promise.all([
          loadWorkspace(),
          loadProjects(),
          loadAllWorkspaces(),
          loadAttachable(),
        ])
      } catch (err) {
        toast.error(apiErrorMessage(err, t('workspaceDetail.toastLoadFail')))
      } finally {
        setLoading(false)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  if (loading) return <LoadingState className="py-24" />

  if (!workspace) {
    return (
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 p-10 text-sm">
        <p className="text-muted-foreground">{t('workspaceDetail.notFound')}</p>
        <Button asChild variant="outline" size="sm">
          <Link to="/workspaces">
            <ArrowLeft />
            {t('nav.workspaces')}
          </Link>
        </Button>
      </div>
    )
  }

  const isOwner = user?.id === workspace.ownerId

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-6 md:p-10">
      <PageTitle title={workspace.name} />

      <HeaderTitle>
        <Button asChild variant="ghost" size="icon-sm">
          <Link to="/workspaces" aria-label={t('nav.workspaces')}>
            <ArrowLeft />
          </Link>
        </Button>
      </HeaderTitle>
      <HeaderActions>
        <MemberPill
          members={workspace.members.map((m) => ({
            id: m.userId,
            name: m.user.name,
            avatar: m.user.avatar,
          }))}
          onClick={() => setShareOpen(true)}
        />
        {isOwner && attachable.length > 0 && (
          <Select onValueChange={(pid) => void attachProject(pid)}>
            <SelectTrigger
              size="sm"
              className="hidden w-auto min-w-[200px] md:flex [&>span]:truncate">
              <FolderPlus className="size-4 shrink-0" />
              <SelectValue
                placeholder={t('workspaceDetail.attachPlaceholder')}
              />
            </SelectTrigger>
            <SelectContent>
              {attachable.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {isOwner && (
          <Button
            variant="outline"
            size="sm"
            className="hidden sm:flex"
            onClick={() => setShareOpen(true)}>
            <UserPlus />
            {t('workspaceDetail.invite')}
          </Button>
        )}
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus />
          {t('workspaceDetail.createProject')}
        </Button>
      </HeaderActions>

      <div className="flex flex-col gap-3">
        <div className="-ml-1.5">
          <WorkspaceSwitcher
            size="lg"
            current={{ id: workspace.id, name: workspace.name }}
            workspaces={allWorkspaces.map((w) => ({
              id: w.id,
              name: w.name,
            }))}
            onCreated={loadAllWorkspaces}
          />
        </div>
        <div className="text-muted-foreground flex items-center gap-2 pl-1.5 text-xs">
          <span className="font-mono">/{workspace.slug}</span>
          <span>·</span>
          <span>
            {t('workspaceDetail.membersCount', {
              count: workspace.members.length,
            })}
          </span>
          <span>·</span>
          <span>
            {t('workspaceDetail.projectsCount', { count: projects.length })}
          </span>
        </div>
        {workspace.description && (
          <p className="text-muted-foreground pl-1.5 text-sm">
            {workspace.description}
          </p>
        )}
      </div>

      <Tabs defaultValue="projects">
        <TabsList>
          <TabsTrigger value="projects">{t('nav.projects')}</TabsTrigger>
          <TabsTrigger value="members">
            {t('workspaceDetail.tabMembers')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="projects" className="mt-5">
          {projects.length > 0 ? (
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((p) => (
                <ProjectCard key={p.id} project={p} onChanged={loadProjects} />
              ))}
            </section>
          ) : (
            <EmptyState
              icon={Building2}
              title={t('workspaceDetail.emptyProjects')}
            />
          )}
        </TabsContent>

        <TabsContent value="members" className="mt-5">
          <MembersSection
            workspace={workspace}
            isOwner={isOwner}
            currentUserId={user?.id}
            onChanged={loadWorkspace}
          />
        </TabsContent>
      </Tabs>

      <WorkspaceShareDialog
        workspace={workspace}
        isOwner={isOwner}
        open={shareOpen}
        onOpenChange={setShareOpen}
        onChanged={loadWorkspace}
      />
      <CreateProjectDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        source={createSource}
        onSourceChange={setCreateSource}
        workspaces={allWorkspaces}
        defaultWorkspaceId={workspace.id}
        onCreated={async () => {
          await Promise.all([loadProjects(), loadAttachable()])
        }}
      />
    </div>
  )
}
