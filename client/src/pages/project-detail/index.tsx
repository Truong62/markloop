import { LoadingState } from '@/components/loading-state'
import { PageTitle } from '@/components/page-title'
import { PromptTab } from '@/components/prompt-tab'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/contexts/auth-context'
import { useMentionables } from '@/hooks/useMentionables'
import { useRealtime } from '@/hooks/useRealtime'
import type { FeedbackFilter } from '@/lib/pin-lifecycle'
import { apiErrorMessage } from '@/lib/utils'
import { pinService, type Pin } from '@/services/pinService'
import { projectService, type Project } from '@/services/projectService'
import {
  ArrowLeft,
  GitBranch,
  MessageSquare,
  Settings as SettingsIcon,
  Sparkles,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { FeedbackTab } from './feedback-tab'
import { OverviewTab } from './overview-tab'
import { PinDrawer } from './pin-drawer'
import { ProjectHeader } from './project-header'
import { SettingsTab } from './settings/settings-tab'
import { SourceEditorDialog } from './source-editor-dialog'
import { VersionsTab } from './versions-tab'

export default function ProjectDetail() {
  const { slug = '' } = useParams()
  const { user } = useAuth()
  const { t } = useTranslation()
  const [project, setProject] = useState<Project | null>(null)
  const [pins, setPins] = useState<Pin[]>([])
  const [loading, setLoading] = useState(true)

  const loadProject = useCallback(async () => {
    const p = await projectService.getBySlug(slug)
    setProject(p)
    return p
  }, [slug])

  const [searchParams, setSearchParams] = useSearchParams()
  const tab = searchParams.get('tab') ?? 'overview'
  const setTab = useCallback(
    (next: string) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev)
          if (next === 'overview') params.delete('tab')
          else params.set('tab', next)
          return params
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )
  const [feedbackFilter, setFeedbackFilter] = useState<FeedbackFilter>('all')
  const [openPin, setOpenPin] = useState<Pin | null>(null)

  const canTagAgent =
    project?.myRole === 'OWNER' ||
    project?.myRole === 'EDITOR' ||
    (!!project && user?.id === project.ownerId)
  const { users: mentionUsers, agents: mentionAgents } = useMentionables({
    project,
    currentUserId: user?.id,
    canTagAgent,
  })
  const connectAgent = useCallback(() => setTab('settings'), [setTab])
  const [editor, setEditor] = useState<{
    open: boolean
    jumpPinId: string | null
  }>({ open: false, jumpPinId: null })
  const [editorKey, setEditorKey] = useState(0)
  const [versionsTick, setVersionsTick] = useState(0)

  const loadPins = useCallback(async () => {
    if (!project) return
    try {
      const list = await pinService.list(project.id)
      setPins(list)
      setOpenPin((cur) =>
        cur ? (list.find((p) => p.id === cur.id) ?? null) : null,
      )
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projectDetail.toastLoadFeedback')))
    }
  }, [project, t])

  const { others } = useRealtime(project?.id, {
    authorName: user?.name,
    handlers: {
      onPinCreated: (pin) =>
        setPins((prev) =>
          prev.some((p) => p.id === pin.id) ? prev : [...prev, pin],
        ),
      onPinStatus: (pin) => {
        setPins((prev) => prev.map((p) => (p.id === pin.id ? pin : p)))
        setOpenPin((cur) => (cur && cur.id === pin.id ? pin : cur))
      },
      onPinDeleted: (pinId) => {
        setPins((prev) => prev.filter((p) => p.id !== pinId))
        setOpenPin((cur) => (cur && cur.id === pinId ? null : cur))
      },
      onCommentCreated: (comment) => {
        const merge = (p: Pin): Pin =>
          p.id === comment.pinId && !p.comments.some((c) => c.id === comment.id)
            ? { ...p, comments: [...p.comments, comment] }
            : p
        setPins((prev) => prev.map(merge))
        setOpenPin((cur) => (cur ? merge(cur) : cur))
      },
      onPinsStale: () => void loadPins(),
    },
  })

  const openEditor = useCallback((jumpPinId?: string) => {
    setEditorKey((k) => k + 1)
    setEditor({ open: true, jumpPinId: jumpPinId ?? null })
  }, [])

  const onEditorSaved = useCallback(async () => {
    await loadPins()
    setVersionsTick((n) => n + 1)
  }, [loadPins])

  useEffect(() => {
    // Stale-response guard (same pattern as public-preview): a fast slug change must not
    // let the slower earlier response overwrite the newer project/pins.
    let active = true
    void (async () => {
      setLoading(true)
      try {
        const p = await projectService.getBySlug(slug)
        const list = await pinService.list(p.id)
        if (!active) return
        setProject(p)
        setPins(list)
      } catch (err) {
        if (active)
          toast.error(apiErrorMessage(err, t('projectDetail.toastLoadProject')))
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [slug, t])

  if (loading) return <LoadingState className="py-24" />

  if (!project) {
    return (
      <div className="mx-auto flex max-w-5xl flex-col items-center gap-3 p-10 text-sm">
        <p className="text-muted-foreground">{t('projectDetail.notFound')}</p>
        <Button asChild variant="outline" size="sm">
          <Link to="/">
            <ArrowLeft />
            {t('projectDetail.backToProjects')}
          </Link>
        </Button>
      </div>
    )
  }

  const role =
    project.myRole ?? (user?.id === project.ownerId ? 'OWNER' : 'NONE')
  const isOwner = role === 'OWNER'
  const canEdit = role === 'OWNER' || role === 'EDITOR'

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 md:p-10">
      <PageTitle title={project.name} />
      <ProjectHeader
        project={project}
        others={others}
        isOwner={isOwner}
        onChanged={async () => {
          await loadProject()
        }}
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="max-w-full overflow-x-auto">
          <TabsTrigger value="overview">
            {t('projectDetail.tabOverview')}
          </TabsTrigger>
          <TabsTrigger value="feedback">
            <MessageSquare />
            {t('projectDetail.tabFeedback')}
          </TabsTrigger>
          <TabsTrigger value="versions">
            <GitBranch />
            {t('projectDetail.tabVersions')}
          </TabsTrigger>
          <TabsTrigger value="prompt">
            <Sparkles />
            {t('projectDetail.tabPrompt')}
          </TabsTrigger>
          <TabsTrigger value="settings">
            <SettingsIcon />
            {t('projectDetail.tabSettings')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-5">
          <OverviewTab
            pins={pins}
            project={project}
            onOpenPin={setOpenPin}
            onGoto={(f) => {
              setFeedbackFilter(f)
              setTab('feedback')
            }}
            onGotoMembers={() => setTab('settings')}
          />
        </TabsContent>
        <TabsContent value="feedback" className="mt-5">
          <FeedbackTab
            pins={pins}
            slug={project.slug}
            filter={feedbackFilter}
            setFilter={setFeedbackFilter}
            onOpenPin={setOpenPin}
          />
        </TabsContent>
        <TabsContent value="versions" className="mt-5">
          <VersionsTab
            projectId={project.id}
            canEdit={canEdit}
            isOwner={isOwner}
            reloadTick={versionsTick}
            onEditSource={() => openEditor()}
          />
        </TabsContent>
        <TabsContent value="prompt" className="mt-5">
          <PromptTab key={project.id} project={project} pins={pins} />
        </TabsContent>
        <TabsContent value="settings" className="mt-5">
          <SettingsTab
            project={project}
            isOwner={isOwner}
            currentUserId={user?.id}
            onChanged={async () => {
              await loadProject()
            }}
          />
        </TabsContent>
      </Tabs>

      <Sheet open={!!openPin} onOpenChange={(o) => !o && setOpenPin(null)}>
        <SheetContent showClose={false} className="gap-0 p-0">
          {openPin && (
            <PinDrawer
              key={openPin.id}
              pin={openPin}
              index={pins.findIndex((p) => p.id === openPin.id) + 1}
              currentUserId={user?.id}
              myRole={role}
              mentionUsers={mentionUsers}
              mentionAgents={mentionAgents}
              canTagAgent={canTagAgent}
              onConnectAgent={connectAgent}
              onClose={() => setOpenPin(null)}
              onChanged={loadPins}
              onEditSource={(pinId) => {
                setOpenPin(null)
                openEditor(pinId)
              }}
            />
          )}
        </SheetContent>
      </Sheet>

      <SourceEditorDialog
        key={editorKey}
        projectId={project.id}
        pins={pins}
        open={editor.open}
        autoJumpPinId={editor.jumpPinId}
        onOpenChange={(o) => setEditor((e) => ({ ...e, open: o }))}
        onSaved={onEditorSaved}
      />
    </div>
  )
}
