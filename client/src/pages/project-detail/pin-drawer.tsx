import { CommentRow } from '@/components/comment-row'
import { ImageGrid } from '@/components/image-grid'
import { MentionText } from '@/components/mention-text'
import { MentionTextarea } from '@/components/mention-textarea'
import { PinTags } from '@/components/pin-tags'
import { SelectorChip } from '@/components/selector-chip'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { UserAvatar } from '@/components/user-avatar'
import {
  buildMentions,
  type MentionAgent,
  type MentionUser,
  type PickedMention,
} from '@/lib/mentions'
import { NEXT_ACTIONS, canDoStatus } from '@/lib/pin-lifecycle'
import { apiErrorMessage, formatDateTime } from '@/lib/utils'
import { pinService, type Pin, type PinStatus } from '@/services/pinService'
import type { EffectiveRole } from '@/services/projectService'
import { uploadService } from '@/services/uploadService'
import { Code2, Loader2, Pencil, Send, X } from 'lucide-react'
import { useState, type ClipboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { PinStatusBadge } from './pin-status-badge'
import { displayName } from './utils'

const ACTION_KEY: Record<PinStatus, string> = {
  OPEN: 'start',
  IN_PROGRESS: 'start',
  APPLIED: 'markApplied',
  VERIFIED: 'approveCorrect',
  REOPENED: 'reopen',
}

export function PinDrawer({
  pin,
  index,
  currentUserId,
  myRole,
  mentionUsers,
  mentionAgents,
  canTagAgent,
  onConnectAgent,
  onClose,
  onChanged,
  onEditSource,
}: {
  pin: Pin
  index: number
  currentUserId?: string
  myRole?: EffectiveRole
  mentionUsers: MentionUser[]
  mentionAgents: MentionAgent[]
  canTagAgent: boolean
  onConnectAgent?: () => void
  onClose: () => void
  onChanged: () => void | Promise<void>
  onEditSource: (pinId: string) => void
}) {
  const [reply, setReply] = useState('')
  const [picked, setPicked] = useState<PickedMention[]>([])
  const [sending, setSending] = useState(false)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editText, setEditText] = useState(pin.text)
  const [attached, setAttached] = useState<{ key: string; url: string } | null>(
    null,
  )
  const [uploading, setUploading] = useState(false)
  const { t } = useTranslation()

  const perms = {
    isOwner: myRole === 'OWNER',
    canEditWork: myRole === 'OWNER' || myRole === 'EDITOR',
    isAuthor: !!currentUserId && pin.authorId === currentUserId,
    isGuestPin: pin.authorId == null,
  }
  const canEdit = perms.isAuthor || perms.isOwner
  const actions = NEXT_ACTIONS[pin.status].filter((a) =>
    canDoStatus(a.to, perms),
  )
  const authorLabel = displayName(pin, t('projectDetail.guest'))

  const changeStatus = async (to: PinStatus): Promise<boolean> => {
    setBusy(true)
    try {
      await pinService.updateStatus(pin.id, to)
      await onChanged()
      return true
    } catch (err) {
      toast.error(
        apiErrorMessage(err, t('projectDetail.drawer.toastStatusFail')),
      )
      return false
    } finally {
      setBusy(false)
    }
  }

  const handleAction = async (to: PinStatus) => {
    const ok = await changeStatus(to)
    if (ok && to === 'IN_PROGRESS') onEditSource(pin.id)
  }

  const saveEdit = async () => {
    const txt = editText.trim()
    if (!txt) return
    try {
      await pinService.updateText(pin.id, txt)
      setEditing(false)
      await onChanged()
      toast.success(t('projectDetail.drawer.toastEdited'))
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projectDetail.drawer.toastEditFail')))
    }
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
      setAttached(await uploadService.uploadFile(file, 'feedback'))
    } catch (err) {
      toast.error(
        apiErrorMessage(err, t('projectDetail.drawer.toastReplyFail')),
      )
    } finally {
      setUploading(false)
    }
  }

  const sendReply = async () => {
    if (sending) return
    if (!reply.trim() && !attached) return
    setSending(true)
    try {
      const mentions = buildMentions(reply, picked)
      await pinService.addComment(pin.id, {
        text: reply.trim(),
        imageUrl: attached?.key ?? undefined,
        mentions: mentions.length ? mentions : undefined,
      })
      setReply('')
      setPicked([])
      setAttached(null)
      await onChanged()
      toast.success(t('projectDetail.drawer.toastReplySent'))
    } catch (err) {
      toast.error(
        apiErrorMessage(err, t('projectDetail.drawer.toastReplyFail')),
      )
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <SheetHeader className="flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="bg-primary text-primary-foreground flex size-5 items-center justify-center rounded-full text-[10px] font-semibold">
            {index}
          </span>
          <SheetTitle>{t('projectDetail.drawer.title', { index })}</SheetTitle>
        </div>
        <button
          onClick={onClose}
          className="text-muted-foreground hover:text-foreground cursor-pointer">
          <X className="size-4" />
        </button>
      </SheetHeader>

      <div className="flex-1 overflow-y-auto px-5 py-4">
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
          <PinStatusBadge status={pin.status} />
        </div>

        {editing ? (
          <div className="mt-3 space-y-2">
            <Textarea
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              className="max-h-48 min-h-20 resize-none text-sm"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setEditing(false)
                  setEditText(pin.text)
                }}>
                {t('common.cancel')}
              </Button>
              <Button size="sm" onClick={() => void saveEdit()}>
                {t('common.save')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex items-start justify-between gap-2">
            <MentionText
              text={pin.text}
              mentions={pin.mentions}
              className="text-muted-foreground text-sm leading-relaxed"
            />
            {canEdit && (
              <button
                onClick={() => {
                  setEditText(pin.text)
                  setEditing(true)
                }}
                className="text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
                aria-label={t('common.edit')}>
                <Pencil className="size-3.5" />
              </button>
            )}
          </div>
        )}

        <ImageGrid urls={pin.imageUrl} className="mt-2" />

        {pin.anchor && (
          <SelectorChip
            selector={pin.anchor.selector}
            variant="boxed"
            className="mt-3"
          />
        )}

        <PinTags
          pinId={pin.id}
          projectId={pin.projectId}
          tags={pin.intentTags}
          canManage={canEdit}
          onChanged={onChanged}
        />
        <div className="mt-3 flex flex-wrap gap-1.5">
          {actions.map((a) => (
            <Button
              key={a.to}
              size="sm"
              variant={a.variant}
              className={a.className}
              disabled={busy}
              onClick={() => void handleAction(a.to)}>
              {t(`projectDetail.actions.${ACTION_KEY[a.to]}`)}
            </Button>
          ))}
          {perms.canEditWork && pin.status === 'IN_PROGRESS' && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => onEditSource(pin.id)}>
              <Code2 />
              {t('projectDetail.drawer.editSource')}
            </Button>
          )}
        </div>

        {pin.comments.length > 0 && (
          <>
            <Separator className="my-4" />
            <p className="text-muted-foreground mb-3 text-xs font-medium">
              {t('projectDetail.drawer.commentCount', {
                count: pin.comments.length,
              })}
            </p>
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
      </div>

      <div className="border-t p-4">
        {(attached || uploading) && (
          <div className="mb-2 flex items-center gap-2">
            {uploading ? (
              <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
                <Loader2 className="size-3.5 animate-spin" />
                {t('common.loading')}
              </span>
            ) : (
              attached && (
                <div className="relative">
                  <img
                    src={attached.url}
                    alt=""
                    className="size-14 rounded-md border object-cover"
                  />
                  <button
                    onClick={() => setAttached(null)}
                    className="bg-background absolute -top-1.5 -right-1.5 rounded-full border p-0.5 shadow-sm"
                    aria-label={t('common.remove')}>
                    <X className="size-3" />
                  </button>
                </div>
              )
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
            onPaste={(e) => void handlePaste(e)}
            onSubmitShortcut={() => void sendReply()}
            placeholder={t('projectDetail.drawer.replyPlaceholder')}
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
        <p className="text-muted-foreground mt-1.5 text-[11px]">
          {t('projectDetail.drawer.sendHint')}
        </p>
      </div>
    </div>
  )
}
