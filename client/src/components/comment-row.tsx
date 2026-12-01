import { AiInterpretation } from '@/components/ai-interpretation'
import { ImageGrid } from '@/components/image-grid'
import { MentionText } from '@/components/mention-text'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { apiErrorMessage, cn, formatDateTime } from '@/lib/utils'
import { pinService, type PinComment } from '@/services/pinService'
import { Check, CornerDownRight, Loader2, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

export function AgentAvatar({ className }: { className?: string }) {
  return (
    <img
      src="/favicon.svg"
      alt="Markloop Agent"
      className={cn(
        'shrink-0 rounded-full bg-white p-0.5 ring-1 ring-black/5',
        className,
      )}
    />
  )
}

export function CommentRow({
  comment: c,
  currentUserId,
  isOwner,
  guestLabel,
  onChanged,
}: {
  comment: PinComment
  currentUserId?: string
  isOwner?: boolean
  guestLabel: string
  onChanged: () => void | Promise<void>
}) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(c.text)
  const [busy, setBusy] = useState(false)

  const canManage =
    (!!currentUserId && c.authorId === currentUserId) || !!isOwner

  if (c.kind === 'update') {
    return (
      <div className="bg-muted/40 rounded-lg border p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <AgentAvatar className="size-5" />
          <span className="text-xs font-semibold">
            {t('comment.agentName')}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
            <Check className="size-3" />
            {t('comment.applied')}
            {c.versionLabel ? ` ${c.versionLabel}` : ''}
          </span>
          <span className="text-muted-foreground ml-auto text-[11px]">
            {formatDateTime(c.createdAt)}
          </span>
        </div>
        {c.text && <AiInterpretation text={c.text} className="mt-1.5" />}
      </div>
    )
  }

  const save = async () => {
    const txt = text.trim()
    if (!txt || busy) return
    setBusy(true)
    try {
      await pinService.updateComment(c.id, txt)
      setEditing(false)
      await onChanged()
    } catch (err) {
      toast.error(apiErrorMessage(err, t('comment.editFail')))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await pinService.deleteComment(c.id)
      await onChanged()
    } catch (err) {
      toast.error(apiErrorMessage(err, t('comment.deleteFail')))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="group/c flex gap-2">
      <CornerDownRight className="text-muted-foreground mt-1 size-3.5 shrink-0" />
      <div className="bg-muted/50 flex-1 rounded-lg px-2.5 py-2">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-medium">
            {c.author?.name ?? c.authorName ?? guestLabel}
          </span>
          <span className="text-muted-foreground text-[11px]">
            {formatDateTime(c.createdAt)}
          </span>
          {canManage && !editing && (
            <span className="ml-auto flex items-center gap-1 opacity-0 transition-opacity group-hover/c:opacity-100">
              <button
                onClick={() => {
                  setText(c.text)
                  setEditing(true)
                }}
                title={t('common.edit')}
                className="text-muted-foreground hover:text-foreground">
                <Pencil className="size-3" />
              </button>
              <button
                onClick={() => void remove()}
                disabled={busy}
                title={t('common.delete')}
                className="text-muted-foreground hover:text-destructive">
                <Trash2 className="size-3" />
              </button>
            </span>
          )}
        </div>

        {editing ? (
          <div className="mt-1 flex flex-col gap-1.5">
            <Textarea
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="max-h-40 min-h-14 resize-none text-xs"
            />
            <div className="flex gap-1.5">
              <Button
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => void save()}
                disabled={busy}>
                {busy ? <Loader2 className="animate-spin" /> : null}
                {t('common.save')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs"
                onClick={() => {
                  setEditing(false)
                  setText(c.text)
                }}>
                {t('common.cancel')}
              </Button>
            </div>
          </div>
        ) : (
          <>
            {c.text && (
              <MentionText
                text={c.text}
                mentions={c.mentions}
                className="mt-0.5 block text-xs leading-relaxed"
              />
            )}
            <ImageGrid urls={c.imageUrl} />
          </>
        )}
      </div>
    </div>
  )
}
