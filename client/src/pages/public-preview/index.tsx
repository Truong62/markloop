import { API_BASE_URL } from '@/axios'
import { PageTitle } from '@/components/page-title'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { useAuth } from '@/contexts/auth-context'
import { useMentionables } from '@/hooks/useMentionables'
import { useRealtime } from '@/hooks/useRealtime'
import type { ElementPick } from '@/lib/prototype-doc'
import { apiErrorMessage } from '@/lib/utils'
import {
  pinService,
  prototypeUrl,
  type Mention,
  type Pin,
} from '@/services/pinService'
import { projectService, type Project } from '@/services/projectService'
import { isAxiosError } from 'axios'
import { Loader2, MessageSquare, X } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { AgentSessionGuide } from './agent-session-guide'
import { CollaboratorCursors } from './collaborator-cursors'
import { CommentsDrawer } from './comments-drawer'
import { DEVICES, type Device, type Mode } from './constants'
import { FeedbackComposer } from './feedback-composer'
import { ModeBar } from './mode-bar'
import { OnboardingTour } from './onboarding-tour'
import { PinDrawer } from './pin-drawer'
import { PreviewHeader } from './preview-header'

const API_ORIGIN = new URL(API_BASE_URL, window.location.href).origin

export default function PublicPreview() {
  const { slug = '' } = useParams()
  const { user, logout, isLoading: authLoading } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()

  const goLogin = useCallback(() => {
    // Preserve where the guest is so login/signup returns them here. The ?redirect= query survives a
    // reload and the login↔signup hop (router state does not), fixing reviewers landing on the default page.
    const redirect = encodeURIComponent(location.pathname + location.search)
    navigate(`/login?redirect=${redirect}`, {
      state: { from: { pathname: location.pathname } },
    })
  }, [navigate, location.pathname, location.search])

  const [project, setProject] = useState<Project | null>(null)
  const canTagAgent =
    project?.myRole === 'OWNER' || project?.myRole === 'EDITOR'
  const { users: mentionUsers, agents: mentionAgents } = useMentionables({
    project,
    currentUserId: user?.id,
    canTagAgent,
  })

  const [guideOpen, setGuideOpen] = useState(false)
  const connectAgent = useCallback(() => setGuideOpen(true), [])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [pins, setPins] = useState<Pin[]>([])
  const [agentSeenAt, setAgentSeenAt] = useState<string | null>(null)
  const recheckAgent = useCallback(async () => {
    if (!project) return
    try {
      const p = await projectService.getBySlug(project.slug)
      if (p.mcpSeenAt)
        setAgentSeenAt((cur) =>
          cur && cur > p.mcpSeenAt! ? cur : p.mcpSeenAt!,
        )
    } catch (err) {
      // Surface the failure — the caller's spinner (ai-status-chip) resolves silently otherwise.
      toast.error(apiErrorMessage(err, t('publicPreview.recheckFail')))
    }
  }, [project, t])

  const iframeRef = useRef<HTMLIFrameElement>(null)
  // The prototype iframe posts a 'ready' message once its document has loaded. Posting before then targets
  // an about:blank window still on the app origin → a targetOrigin-mismatch warning and a dropped message.
  // Gate outbound posts on this handshake; reset it whenever the iframe src changes (reload).
  const iframeReadyRef = useRef(false)
  // Cache-bust counter for the prototype iframe — bumped when a new version publishes (realtime) so the
  // iframe reloads with the fresh HTML/CSS instead of requiring a manual page reload.
  const prototypeVersionRef = useRef(0)
  // The iframe src embeds the access token (see prototypeUrl), so it is computed once per
  // (project id, prototype version) and stored — deriving it at render time would change the
  // URL on every token rotation and reload the prototype mid-review, losing reviewer state.
  const [iframeSrc, setIframeSrc] = useState<string | null>(null)
  // Id of the project the current iframeSrc was built for (null = none rendered yet). Also
  // lets the load effect below tell a first load failure from a failed refetch of a
  // project that is already on screen.
  const srcProjectIdRef = useRef<string | null>(null)
  const [mode, setMode] = useState<Mode>('view')
  const [draft, setDraft] = useState<ElementPick | null>(null)
  const [openPin, setOpenPin] = useState<Pin | null>(null)

  const [device, setDevice] = useState<Device>('desktop')
  // Toggle pin dot visibility on the canvas (from the comments drawer).
  // `?dots=off` → open the page with dots already hidden (clean screenshot) — ported from the old `?fb=off`.
  const [dotsVisible, setDotsVisible] = useState(
    () => new URLSearchParams(window.location.search).get('dots') !== 'off',
  )
  // Position (viewport-within-iframe) of the element being commented on — the bridge updates it on scroll.
  const [composeRect, setComposeRect] = useState<{
    x: number
    y: number
    w: number
    h: number
  } | null>(null)
  const composerElRef = useRef<HTMLDivElement>(null)

  const interactive = mode === 'edit'
  const interactiveRef = useRef(interactive)

  const setComposing = useCallback((selector: string | null) => {
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'setComposing', selector },
      API_ORIGIN,
    )
  }, [])

  const closeComposer = useCallback(() => {
    setDraft(null)
    setComposeRect(null)
    setComposing(null)
  }, [setComposing])

  useEffect(() => {
    // Wait for the auth bootstrap before the first fetch: fetching while the session is
    // still resolving would issue a guest-scoped request, then refetch once `user` lands
    // (4 requests + a permissions flash instead of 2). Guests resolve quickly (the
    // bootstrap fails fast with no refresh cookie), so their first load is not delayed.
    if (authLoading) return
    let active = true
    void (async () => {
      setLoadError(null)
      try {
        const p = await projectService.getBySlug(slug)
        const list = await pinService.list(p.id)
        if (!active) return
        setProject(p)
        // Freeze the iframe URL once per project (see the iframeSrc comment above): a
        // refetch of the same project (e.g. after login) must NOT rebuild the src, or the
        // rotated token would reload the prototype. Reset the ready handshake only when
        // the src actually changes.
        if (srcProjectIdRef.current !== p.id) {
          srcProjectIdRef.current = p.id
          prototypeVersionRef.current = 0
          iframeReadyRef.current = false
          setIframeSrc(prototypeUrl(p.id))
        }
        setPins(list)
        if (p.mcpSeenAt)
          setAgentSeenAt((cur) =>
            cur && cur > p.mcpSeenAt! ? cur : p.mcpSeenAt!,
          )
        setLoadError(null)
      } catch (err) {
        if (!active) return
        setLoadError(apiErrorMessage(err, ''))
        // A failed refetch (e.g. triggered by a user change) would otherwise leave stale
        // project/permissions rendering silently. Surface it; on an auth/permission error
        // the viewer may no longer see this project — clear it so the error screen renders.
        if (srcProjectIdRef.current) {
          toast.error(apiErrorMessage(err, t('publicPreview.loadFail')))
          const status = isAxiosError(err) ? err.response?.status : undefined
          if (status === 401 || status === 403 || status === 404) {
            srcProjectIdRef.current = null
            setProject(null)
            setIframeSrc(null)
          }
        }
      }
    })()
    return () => {
      active = false
    }
  }, [slug, user?.id, authLoading, t])

  // Full pin-list refetch — recovery path only (e.g. sub-components that mutate without
  // returning the updated entity). The common mutation paths patch state incrementally
  // from the mutation response instead (see applyPin* below).
  const reloadPins = useCallback(async (): Promise<Pin[]> => {
    if (!project) return []
    try {
      const list = await pinService.list(project.id)
      setPins(list)
      return list
    } catch {
      return []
    }
  }, [project])

  const refreshPins = async () => {
    const list = await reloadPins()
    setOpenPin((cur) =>
      cur ? (list.find((p) => p.id === cur.id) ?? cur) : cur,
    )
  }

  // Incremental pin-state patches. Shared by the realtime handlers AND the mutation
  // response paths (drawers, composer): the mutating user's own action is applied from
  // the HTTP response, so it works even when the socket is down (e.g. guests on private
  // projects who receive no realtime events).
  const applyPinCreated = useCallback((pin: Pin) => {
    setPins((prev) =>
      prev.some((p) => p.id === pin.id) ? prev : [...prev, pin],
    )
  }, [])
  const applyPinUpdated = useCallback((pin: Pin) => {
    setPins((prev) => prev.map((p) => (p.id === pin.id ? pin : p)))
    setOpenPin((cur) => (cur && cur.id === pin.id ? pin : cur))
  }, [])
  const applyPinDeleted = useCallback((pinId: string) => {
    setPins((prev) => prev.filter((p) => p.id !== pinId))
    setOpenPin((cur) => (cur && cur.id === pinId ? null : cur))
  }, [])
  const applyCommentCreated = useCallback(
    (comment: Pin['comments'][number]) => {
      const merge = (p: Pin): Pin =>
        p.id === comment.pinId && !p.comments.some((c) => c.id === comment.id)
          ? { ...p, comments: [...p.comments, comment] }
          : p
      setPins((prev) => prev.map(merge))
      setOpenPin((cur) => (cur ? merge(cur) : cur))
    },
    [],
  )

  const { others, cursors, typingByPin, emitCursor, emitTyping } = useRealtime(
    project?.id,
    {
      authorName: user?.name,
      knownUsers: mentionUsers,
      handlers: {
        onPinCreated: applyPinCreated,
        onPinStatus: applyPinUpdated,
        onPinDeleted: applyPinDeleted,
        onCommentCreated: applyCommentCreated,
        onPinsStale: () => void refreshPins(),
        onAgentSeen: (at) => setAgentSeenAt(at),
        // A new version went live → bump the cache-bust version and rebuild the iframe src
        // so the prototype reloads with the fresh HTML/CSS without a manual page reload.
        onPrototypeUpdated: () => {
          const id = srcProjectIdRef.current
          if (!id) return
          prototypeVersionRef.current += 1
          iframeReadyRef.current = false
          setIframeSrc(prototypeUrl(id, prototypeVersionRef.current))
        },
      },
    },
  )

  useEffect(() => {
    interactiveRef.current = interactive
    if (!iframeReadyRef.current) return
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'setInteractive', value: interactive },
      API_ORIGIN,
    )
  }, [interactive])

  const changeMode = useCallback(
    (next: Mode) => {
      if (next === 'edit' && !user) {
        goLogin()
        return
      }
      setMode(next)
      if (next !== 'edit') closeComposer()
    },
    [closeComposer, user, goLogin],
  )

  const postPins = useCallback(() => {
    if (!iframeReadyRef.current) return
    iframeRef.current?.contentWindow?.postMessage(
      {
        type: 'setPins',
        pins: dotsVisible
          ? pins.flatMap((p, i) =>
              p.anchor && p.status !== 'VERIFIED'
                ? [
                    {
                      id: p.id,
                      label: String(i + 1),
                      selector: p.anchor.selector,
                      px: p.anchor.px,
                      py: p.anchor.py,
                    },
                  ]
                : [],
            )
          : [],
        activeId: openPin?.id ?? null,
      },
      API_ORIGIN,
    )
  }, [pins, openPin, dotsVisible])

  const postPinsRef = useRef(postPins)
  useEffect(() => {
    postPinsRef.current = postPins
    postPins()
  }, [postPins])

  const pinsRef = useRef(pins)
  useEffect(() => {
    pinsRef.current = pins
  }, [pins])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (draft) closeComposer()
        else if (mode === 'edit') changeMode('view')
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target && /^(INPUT|TEXTAREA)$/.test(target.tagName)) return
      if (e.key === '?') {
        e.preventDefault()
        toast(t('publicPreview.shortcutToast'))
        return
      }
      const k = e.key.toLowerCase()
      if (!user && (k === 'h' || k === 'c')) return
      if (k === 'v') changeMode('view')
      else if (k === 'h') changeMode('edit')
      else if (k === 'c') changeMode(mode === 'edit' ? 'view' : 'edit')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [changeMode, closeComposer, draft, mode, t, user])

  useEffect(() => {
    // The iframe fires a cursor message per mousemove (can be >100/s). Throttle the
    // relay to the socket to ~30ms, trailing edge, so the last position always wins.
    let cursorTimer: number | null = null
    let lastCursor: { x: number; y: number } | null = null
    const relayCursor = (x: number, y: number) => {
      lastCursor = { x, y }
      if (cursorTimer !== null) return
      cursorTimer = window.setTimeout(() => {
        cursorTimer = null
        if (lastCursor)
          emitCursor({ x: lastCursor.x, y: lastCursor.y, sx: 0, sy: 0 })
      }, 30)
    }
    function onMessage(e: MessageEvent) {
      if (e.origin !== API_ORIGIN) return
      if (e.source !== iframeRef.current?.contentWindow) return
      const d = e.data
      if (!d || typeof d !== 'object') return
      if (d.type === 'ready') {
        iframeReadyRef.current = true
        iframeRef.current?.contentWindow?.postMessage(
          { type: 'setInteractive', value: interactiveRef.current },
          API_ORIGIN,
        )
        postPinsRef.current()
      } else if (d.type === 'pick') {
        const info = d.info as ElementPick
        setDraft(info)
        setComposeRect({ x: info.x, y: info.y, w: info.w, h: info.h })
        setComposing(info.sel)
      } else if (d.type === 'composeRect') {
        setComposeRect(d.rect)
      } else if (d.type === 'cursor') {
        relayCursor(d.x, d.y)
      } else if (d.type === 'pinClick') {
        setOpenPin(pinsRef.current.find((p) => p.id === d.id) ?? null)
      } else if (d.type === 'located' && d.found === false) {
        toast.warning(t('publicPreview.locateNotFound'))
      }
    }
    window.addEventListener('message', onMessage)
    return () => {
      window.removeEventListener('message', onMessage)
      if (cursorTimer !== null) window.clearTimeout(cursorTimer)
    }
  }, [setComposing, emitCursor, t])

  const locate = useCallback((selector: string) => {
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'locate', selector },
      API_ORIGIN,
    )
  }, [])

  const submitPin = useCallback(
    async (
      text: string,
      imageUrl?: string,
      anonymous?: boolean,
      autoFix?: boolean,
      mentions?: Mention[],
    ) => {
      if (!project || !draft || (!text.trim() && !imageUrl)) return
      try {
        const created = await pinService.create(project.id, {
          text: text.trim(),
          imageUrl,
          anonymous,
          autoFix,
          mentions: mentions?.length ? mentions : undefined,
          anchor: {
            selector: draft.sel,
            x: draft.x + draft.sx,
            y: draft.y + draft.sy,
            w: draft.w,
            h: draft.h,
            px: draft.x + draft.sx + draft.w - 12,
            py: draft.y + draft.sy + 12,
            elementText: draft.text || undefined,
          },
        })
        closeComposer()
        // Patch from the response instead of refetching the full list — applyPinCreated
        // dedupes against the realtime pin:created echo of our own action.
        applyPinCreated(created)
        toast.success(t('publicPreview.pinned'))
      } catch (err) {
        toast.error(apiErrorMessage(err, t('publicPreview.pinFail')))
      }
    },
    [project, draft, applyPinCreated, closeComposer, t],
  )

  useLayoutEffect(() => {
    if (!draft || !composeRect) return
    const W = 320
    const compute = () => {
      const node = composerElRef.current
      if (!node) return
      const ifr = iframeRef.current?.getBoundingClientRect()
      const ex = (ifr?.left ?? 0) + composeRect.x
      const ey = (ifr?.top ?? 0) + composeRect.y
      const placeLeft = ex + composeRect.w + 8 + W > window.innerWidth
      const left = placeLeft ? Math.max(8, ex - W - 8) : ex + composeRect.w + 8
      const top = Math.min(
        Math.max(8, ey),
        Math.max(8, window.innerHeight - 360),
      )
      node.style.left = `${left}px`
      node.style.top = `${top}px`
    }
    compute()
    window.addEventListener('scroll', compute, true)
    window.addEventListener('resize', compute)
    return () => {
      window.removeEventListener('scroll', compute, true)
      window.removeEventListener('resize', compute)
    }
  }, [draft, composeRect])

  if (loadError !== null && !project) {
    return (
      <div className="text-muted-foreground flex h-svh flex-col items-center justify-center gap-3 text-sm">
        <MessageSquare className="size-8 opacity-40" />
        <p>{loadError || t('publicPreview.loadFail')}</p>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void navigate('/')}>
            {t('publicPreview.backHome')}
          </Button>
          {!user && (
            <Button size="sm" onClick={goLogin}>
              {t('auth.signIn')}
            </Button>
          )}
        </div>
      </div>
    )
  }

  if (!project) {
    return (
      <div className="text-muted-foreground flex h-svh items-center justify-center gap-2 text-sm">
        <Loader2 className="size-4 animate-spin" />
        {t('publicPreview.loading')}
      </div>
    )
  }

  return (
    <div className="bg-muted/30 flex h-svh flex-col overflow-hidden">
      <PageTitle title={project.name} />
      <PreviewHeader
        project={project}
        pinCount={pins.length}
        others={others}
        agentSeenAt={agentSeenAt}
        user={user}
        device={device}
        onDeviceChange={setDevice}
        onLogin={goLogin}
        onLogout={() => void logout()}
      />

      <div className="relative min-h-0 flex-1 overflow-auto">
        <div
          className="relative mx-auto my-4 max-w-full px-4 transition-[width] duration-200"
          style={{
            width: DEVICES.find((d) => d.value === device)?.width ?? '100%',
          }}>
          <div className="bg-background ring-foreground/10 relative overflow-hidden rounded-xl shadow-sm ring-1">
            {iframeSrc && (
              <iframe
                ref={iframeRef}
                title="prototype"
                src={iframeSrc}
                className="h-[calc(100svh-8.5rem)] min-h-[560px] w-full"
              />
            )}

            <CollaboratorCursors cursors={cursors} />

            {draft &&
              composeRect &&
              createPortal(
                <div
                  ref={composerElRef}
                  className="bg-popover text-popover-foreground ring-foreground/10 fixed z-50 rounded-xl p-4 shadow-lg ring-1"
                  style={{ left: 0, top: 0, width: 320 }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') closeComposer()
                  }}>
                  <FeedbackComposer
                    key={draft.sel}
                    elementText={draft.text}
                    onSubmit={submitPin}
                    onCancel={closeComposer}
                    users={mentionUsers}
                    agents={mentionAgents}
                    canTagAgent={canTagAgent}
                    onConnectAgent={connectAgent}
                    autoFixAvailable={
                      project.allowAutoFix && project.sourceType !== 'URL'
                    }
                  />
                </div>,
                document.body,
              )}
          </div>
        </div>
      </div>

      {mode === 'edit' && (
        <div className="bg-background ring-foreground/10 fixed top-3 left-1/2 z-50 flex w-max -translate-x-1/2 items-center gap-2 rounded-full py-1.5 pr-1.5 pl-3 shadow-md ring-1">
          <span className="size-2 shrink-0 animate-pulse rounded-full bg-blue-500" />
          <span className="text-sm font-medium whitespace-nowrap">
            {t('publicPreview.pinMode')}
          </span>
          <kbd className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[10px] font-medium">
            esc
          </kbd>
          <button
            onClick={() => changeMode('view')}
            aria-label={t('common.cancel')}
            className="text-muted-foreground hover:text-foreground cursor-pointer p-1">
            <X className="size-3.5" />
          </button>
        </div>
      )}

      <ModeBar mode={mode} allowEdit={!!user} onModeChange={changeMode} />

      <Sheet
        open={mode === 'comment' || !!openPin}
        onOpenChange={(o) => {
          if (!o) {
            setOpenPin(null)
            if (mode === 'comment') changeMode('view')
          }
        }}>
        <SheetContent showClose={false} className="gap-0 p-0">
          {openPin ? (
            <PinDrawer
              key={openPin.id}
              pin={openPin}
              index={pins.findIndex((p) => p.id === openPin.id) + 1}
              currentUserId={user?.id}
              myRole={project.myRole}
              mentionUsers={mentionUsers}
              mentionAgents={mentionAgents}
              canTagAgent={canTagAgent}
              onConnectAgent={connectAgent}
              onRecheckAgent={recheckAgent}
              onLocate={locate}
              onLogin={goLogin}
              onBack={() => {
                setOpenPin(null)
                changeMode('comment')
              }}
              onTyping={(typing) => emitTyping(openPin.id, typing)}
              typingNames={(typingByPin[openPin.id] ?? []).map(
                (id) =>
                  others.find((o) => o.clientId === id)?.name ||
                  t('projectDetail.guest'),
              )}
              onClose={() => {
                setOpenPin(null)
                if (mode === 'comment') changeMode('view')
              }}
              onChanged={refreshPins}
              onPinUpdated={applyPinUpdated}
              onPinDeleted={applyPinDeleted}
              onCommentAdded={applyCommentCreated}
            />
          ) : (
            <CommentsDrawer
              pins={pins}
              currentUserId={user?.id}
              myRole={project.myRole}
              dotsVisible={dotsVisible}
              onToggleDots={() => setDotsVisible((v) => !v)}
              onSelect={(pin) => setOpenPin(pin)}
              onClose={() => changeMode('view')}
              onPinUpdated={applyPinUpdated}
              onPinDeleted={applyPinDeleted}
            />
          )}
        </SheetContent>
      </Sheet>

      {project && (
        <AgentSessionGuide
          open={guideOpen}
          onOpenChange={setGuideOpen}
          projectSlug={project.slug}
          // Only a logged-in OWNER/EDITOR can reach the protected /mcp route; everyone else
          // gets an explanatory note instead of a dead-end "Open MCP setup" button.
          canSetup={!!user && canTagAgent}
          isLoggedIn={!!user}
          onLogin={goLogin}
        />
      )}

      {/* Onboarding step 5: guided first pin. Self-gates on ?tour=1. */}
      <OnboardingTour projectSlug={project.slug} pinCount={pins.length} />
    </div>
  )
}
