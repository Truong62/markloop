import { parseInterpretation } from '@/components/ai-interpretation'
import { CommentRow } from '@/components/comment-row'
import { ImageGrid } from '@/components/image-grid'
import { MentionText } from '@/components/mention-text'
import { MentionTextarea } from '@/components/mention-textarea'
import { PinTags } from '@/components/pin-tags'
import { SelectorChip } from '@/components/selector-chip'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { UserAvatar } from '@/components/user-avatar'
import {
  buildMentions,
  type MentionAgent,
  type MentionUser,
  type PickedMention,
} from '@/lib/mentions'
import { canDoStatus } from '@/lib/pin-lifecycle'
import { apiErrorMessage, formatDateTime } from '@/lib/utils'
import {
  pinService,
  type Pin,
  type PinComment,
  type PinStatus,
} from '@/services/pinService'
import type { EffectiveRole } from '@/services/projectService'
import { uploadService } from '@/services/uploadService'
import {
  Check,
  CheckCheck,
  ChevronLeft,
  Crosshair,
  Loader2,
  LogIn,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState, type ClipboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { AiQuestionBanner } from './ai-question-banner'
import { AiStatusChip } from './ai-status-chip'
import { ReplayOverlay } from './replay-overlay'

export function PinDrawer({
  pin,
  index,
  currentUserId,
  myRole,
  mentionUsers,
  mentionAgents,
  canTagAgent,
  onConnectAgent,
  onRecheckAgent,
  onLocate,
  onLogin,
  onBack,
  onTyping,
  typingNames,
  onClose,
  onChanged,
  onPinUpdated,
  onPinDeleted,
  onCommentAdded,
}: {
  pin: Pin
  index: number
  currentUserId?: string
  myRole?: EffectiveRole
  mentionUsers: MentionUser[]
  mentionAgents: MentionAgent[]
  canTagAgent: boolean
  onConnectAgent?: () => void
  onRecheckAgent?: () => void | Promise<void>
  onLocate: (selector: string) => void
  onLogin: () => void
  onBack: () => void
  onTyping: (typing: boolean) => void
  typingNames: string[]
  onClose: () => void
  // Full refetch — recovery path for sub-components that don't return the updated entity.
  onChanged: () => void | Promise<void>
  // Incremental patches from mutation responses (work even when the socket is down).
  onPinUpdated: (pin: Pin) => void
  onPinDeleted: (pinId: string) => void
  onCommentAdded: (comment: PinComment) => void
}) {
  const { t } = useTranslation()
  const [reply, setReply] = useState('')
  const [picked, setPicked] = useState<PickedMention[]>([])
  const [sending, setSending] = useState(false)
  const [anon, setAnon] = useState(false)
  const [attached, setAttached] = useState<{ key: string; url: string }[]>([])
  const [uploading, setUploading] = useState(false)
  const [showReplay, setShowReplay] = useState(false)
  const [retryOpen, setRetryOpen] = useState(false)
  const [retryNote, setRetryNote] = useState('')
  const [retrying, setRetrying] = useState(false)

  const onTypingRef = useRef(onTyping)
  useEffect(() => {
    onTypingRef.current = onTyping
  })
  useEffect(() => () => onTypingRef.current(false), [])
  const composerRef = useRef<HTMLDivElement>(null)

  const authorLabel =
    pin.author?.name ?? pin.authorName ?? t('projectDetail.guest')

  const perms = {
    isOwner: myRole === 'OWNER',
    canEditWork: myRole === 'OWNER' || myRole === 'EDITOR',
    isAuthor: !!currentUserId && pin.authorId === currentUserId,
    isGuestPin: pin.authorId == null,
  }
  const resolved = pin.status === 'VERIFIED'
  const showResolve =
    !resolved && !!currentUserId && canDoStatus('VERIFIED', perms)
  const canDelete = perms.isOwner || perms.isAuthor

  const appliedUpdate = [...pin.comments]
    .reverse()
    .find((c) => c.kind === 'update')
  // NEEDS_INFO counts as active: the agent is waiting on the reviewer's answer, so
  // "Try again" must not offer to re-queue it in parallel.
  const aiActive =
    pin.aiStatus === 'QUEUED' ||
    pin.aiStatus === 'WORKING' ||
    pin.aiStatus === 'FINISHING' ||
    pin.aiStatus === 'NEEDS_INFO'
  const canRetry = pin.aiStatus === 'FAILED' || (!!appliedUpdate && !aiActive)

  // NEEDS_INFO: only the server's explicit clarification comment (kind === 'question') may
  // be shown as the agent's question — any other comment is a human's and must not be
  // misattributed. With no question comment the banner falls back to its generic copy.
  const aiQuestion = (() => {
    if (pin.aiStatus !== 'NEEDS_INFO') return undefined
    return [...pin.comments]
      .reverse()
      .find((c) => c.kind === 'question' && !!c.text.trim())
  })()

  // Applied-summary line reuses the interpretation parser to show ONLY the "Applied"
  // part (single line, truncated); falls back to the raw text for non-conforming comments.
  const appliedSummary = appliedUpdate?.text
    ? (parseInterpretation(appliedUpdate.text)?.applied ?? appliedUpdate.text)
    : undefined

  // Banner CTA → focus the reply box (guests go to login). Posting a reply flips the pin
  // back to QUEUED server-side; realtime + refetch-on-send already re-render this drawer.
  const focusReply = () => {
    if (!currentUserId) return onLogin()
    const el = composerRef.current?.querySelector('textarea')
    el?.focus()
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  const handlePaste = async (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const item = Array.from(e.clipboardData.items).find((i) =>
      i.type.startsWith('image/'),
    )
    if (!item) return
    const file = item.getAsFile()
    if (!file) return
    e.preventDefault()
    setUploading(true)
    try {
      const uploaded = await uploadService.uploadFile(file, 'feedback')
      setAttached((a) => [...a, uploaded])
    } catch (err) {
      toast.error(apiErrorMessage(err, t('publicPreview.toastImageFail')))
    } finally {
      setUploading(false)
    }
  }

  const sendReply = async () => {
    if (sending) return
    if (!reply.trim() && attached.length === 0) return
    setSending(true)
    try {
      const mentions = buildMentions(reply, picked)
      const comment = await pinService.addComment(pin.id, {
        text: reply.trim(),
        imageUrl: attached.map((a) => a.key).join('\n') || undefined,
        anonymous: anon || undefined,
        mentions: mentions.length ? mentions : undefined,
      })
      setReply('')
      setPicked([])
      setAttached([])
      onTyping(false)
      // Patch the new comment from the response (no full refetch). Replying to a
      // NEEDS_INFO pin flips it back to QUEUED server-side — that lives on the pin, not
      // in this response — so only then fall back to the recovery refetch.
      onCommentAdded(comment)
      if (pin.aiStatus === 'NEEDS_INFO') await onChanged()
      toast.success(t('projectDetail.drawer.toastReplySent'))
    } catch (err) {
      toast.error(
        apiErrorMessage(err, t('projectDetail.drawer.toastReplyFail')),
      )
    } finally {
      setSending(false)
    }
  }

  const changeStatus = async (status: PinStatus) => {
    try {
      const updated = await pinService.updateStatus(pin.id, status)
      onPinUpdated(updated)
    } catch (err) {
      toast.error(
        apiErrorMessage(err, t('projectDetail.drawer.toastStatusFail')),
      )
    }
  }

  const deletePin = async () => {
    try {
      await pinService.remove(pin.id)
      onPinDeleted(pin.id)
      toast.success(t('publicPreview.toastDeleted'))
    } catch (err) {
      toast.error(apiErrorMessage(err, t('publicPreview.toastDeleteFail')))
    }
  }

  const retryAi = async () => {
    if (retrying) return
    setRetrying(true)
    try {
      const updated = await pinService.setAiStatus(
        pin.id,
        'QUEUED',
        retryNote.trim() || undefined,
      )
      setRetryOpen(false)
      setRetryNote('')
      onPinUpdated(updated)
      toast.success(t('publicPreview.retryQueued'))
    } catch (err) {
      toast.error(apiErrorMessage(err, t('publicPreview.retryFail')))
    } finally {
      setRetrying(false)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <SheetHeader className="flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="bg-primary text-primary-foreground flex size-5 items-center justify-center rounded-full text-[10px] font-semibold">
            {index}
          </span>
          <SheetTitle>Feedback #{index}</SheetTitle>
        </div>
        <div className="flex items-center gap-0.5">
          {(pin.anchor || pin.imageUrl) && (
            <button
              onClick={() =>
                pin.imageUrl
                  ? setShowReplay(true)
                  : pin.anchor && onLocate(pin.anchor.selector)
              }
              title={
                pin.imageUrl
                  ? t('publicPreview.openReplay')
                  : t('publicPreview.locateElement')
              }
              className="text-muted-foreground hover:text-foreground cursor-pointer p-1">
              <Crosshair className="size-4" />
            </button>
          )}
          {showResolve && (
            <button
              onClick={() => void changeStatus('VERIFIED')}
              title={t('publicPreview.markDone')}
              className="text-muted-foreground hover:text-foreground cursor-pointer p-1">
              <Check className="size-4" />
            </button>
          )}
          {canDelete && (
            <button
              onClick={() => void deletePin()}
              title={t('common.delete')}
              className="text-muted-foreground hover:text-destructive cursor-pointer p-1">
              <Trash2 className="size-4" />
            </button>
          )}
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground cursor-pointer p-1">
            <X className="size-4" />
          </button>
        </div>
      </SheetHeader>
      {showReplay && (
        <ReplayOverlay
          pin={pin}
          onLocate={onLocate}
          onClose={() => setShowReplay(false)}
        />
      )}

      <div className="flex-1 overflow-y-auto px-5 py-4">
        <button
          onClick={onBack}
          className="text-muted-foreground hover:text-foreground mb-3 inline-flex cursor-pointer items-center gap-1 text-xs font-medium">
          <ChevronLeft className="size-4" /> {t('publicPreview.allFeedback')}
        </button>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserAvatar name={authorLabel} className="size-7" />
            <div className="leading-tight">
              <p className="text-sm font-medium">{authorLabel}</p>
              <p className="text-muted-foreground text-[11px]">
                {formatDateTime(pin.createdAt)}
              </p>
            </div>
          </div>
          {/* Per original design: an open pin shows NO pill — only a badge once
              done ("✨ Applied" / "✓✓ Resolved"); open state already has a dot in the list. */}
          {pin.status === 'APPLIED' && (
            <Badge variant="secondary" className="gap-1">
              <Sparkles className="size-3" />
              {t('publicPreview.applied')}
            </Badge>
          )}
          {resolved && (
            <span className="text-muted-foreground flex items-center gap-1 text-xs">
              <CheckCheck className="size-3.5" />
              {t('publicPreview.filter.resolved')}
            </span>
          )}
        </div>

        <MentionText
          text={pin.text}
          mentions={pin.mentions}
          className="text-muted-foreground mt-3 block text-sm leading-relaxed"
        />

        <ImageGrid urls={pin.imageUrl} className="mt-2" />

        {pin.anchor && (
          <SelectorChip
            selector={pin.anchor.selector}
            variant="boxed"
            className="mt-3"
            onLocate={() => onLocate(pin.anchor!.selector)}
          />
        )}

        {pin.aiStatus === 'NEEDS_INFO' && (
          <AiQuestionBanner
            question={aiQuestion?.text}
            mentions={aiQuestion?.mentions}
            onReply={focusReply}
            className="mt-4"
          />
        )}

        <PinTags
          pinId={pin.id}
          projectId={pin.projectId}
          tags={pin.intentTags}
          canManage={perms.isAuthor || perms.isOwner}
          onChanged={onChanged}
        />

        {appliedUpdate && (
          <div className="bg-muted/60 mt-4 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs">
            <span className="size-2 shrink-0 rounded-full bg-green-600" />
            <p className="min-w-0 flex-1 truncate">
              <strong className="text-foreground">
                {appliedUpdate.versionLabel
                  ? t('publicPreview.appliedAt', {
                      version: appliedUpdate.versionLabel,
                    })
                  : t('publicPreview.applied')}
              </strong>
              {appliedSummary && (
                <span className="text-muted-foreground">
                  {' — '}
                  {appliedSummary}
                </span>
              )}
            </p>
          </div>
        )}

        {canRetry && (
          <div className="mt-2">
            {retryOpen ? (
              <div className="flex items-center gap-1.5">
                <Input
                  value={retryNote}
                  onChange={(e) => setRetryNote(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !retrying) void retryAi()
                    if (e.key === 'Escape') setRetryOpen(false)
                  }}
                  placeholder={t('publicPreview.retryNotePlaceholder')}
                  className="h-7 flex-1 text-xs"
                  autoFocus
                />
                <Button
                  size="xs"
                  disabled={retrying}
                  onClick={() => void retryAi()}>
                  {retrying ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    t('publicPreview.tryAgain')
                  )}
                </Button>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={t('common.cancel')}
                  onClick={() => setRetryOpen(false)}>
                  <X />
                </Button>
              </div>
            ) : (
              <Button
                size="xs"
                variant="outline"
                onClick={() =>
                  currentUserId ? setRetryOpen(true) : onLogin()
                }>
                <RotateCcw />
                {t('publicPreview.tryAgain')}
              </Button>
            )}
          </div>
        )}

        {pin.comments.length > 0 && (
          <>
            <Separator className="my-4" />
            <div className="space-y-3">
              {pin.comments.map((c) => (
                <CommentRow
                  key={c.id}
                  comment={c}
                  currentUserId={currentUserId}
                  isOwner={perms.isOwner}
                  guestLabel={t('projectDetail.guest')}
                  onChanged={onChanged}
                />
              ))}
            </div>
          </>
        )}

        {/* Background AI status goes LAST (below comments) — placing it on top would clutter the UI when tagging an agent.
            Forward the connect/recheck handlers so a QUEUED pin shows actionable buttons, not a dead-end message. */}
        <AiStatusChip
          pin={pin}
          showFailed
          onConnect={onConnectAgent}
          onRecheck={onRecheckAgent}
          className="mt-4"
        />
      </div>

      <div ref={composerRef} className="border-t p-4">
        {typingNames.length > 0 && (
          <p className="text-muted-foreground mb-1.5 text-[11px] italic">
            {t('publicPreview.typing', { names: typingNames.join(', ') })}
          </p>
        )}
        {currentUserId ? (
          <>
            {(attached.length > 0 || uploading) && (
              <div className="mb-2 flex flex-wrap items-center gap-2">
                {attached.map((img, i) => (
                  <div key={img.key} className="relative">
                    <img
                      src={img.url}
                      alt={t('common.imageNth', { n: i + 1 })}
                      className="size-14 rounded-md border object-cover"
                    />
                    <button
                      onClick={() =>
                        setAttached((a) => a.filter((_, j) => j !== i))
                      }
                      className="bg-background absolute -top-1.5 -right-1.5 rounded-full border p-0.5 shadow-sm"
                      aria-label={t('publicPreview.removeImage')}>
                      <X className="size-3" />
                    </button>
                  </div>
                ))}
                {uploading && (
                  <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
                    <Loader2 className="size-3.5 animate-spin" />
                    {t('projectDetail.drawer.uploadingImage')}
                  </span>
                )}
              </div>
            )}
            <div className="flex items-end gap-2">
              <MentionTextarea
                value={reply}
                onChange={setReply}
                mentions={picked}
                onMentionsChange={setPicked}
                users={mentionUsers}
                agents={mentionAgents}
                canTagAgent={canTagAgent}
                onConnectAgent={onConnectAgent}
                onTyping={onTyping}
                onPaste={(e) => void handlePaste(e)}
                onSubmitShortcut={() => void sendReply()}
                placeholder={t('publicPreview.replyPlaceholder')}
                className="max-h-32 min-h-10 resize-none"
                rows={1}
                placement="top"
              />
              <Button
                size="icon"
                aria-label={t('projectDetail.drawer.sendReply')}
                disabled={sending || uploading}
                onClick={() => void sendReply()}>
                {sending ? <Loader2 className="animate-spin" /> : <Send />}
              </Button>
            </div>
            <label className="text-muted-foreground mt-1.5 flex cursor-pointer items-center gap-1.5 text-[11px]">
              <Checkbox
                checked={anon}
                onCheckedChange={(v) => setAnon(v === true)}
                className="size-3.5"
              />
              {t('publicPreview.replyAnon')}
            </label>
          </>
        ) : (
          <Button variant="outline" className="w-full" onClick={onLogin}>
            <LogIn />
            {t('publicPreview.loginToReply')}
          </Button>
        )}
      </div>
    </div>
  )
}
