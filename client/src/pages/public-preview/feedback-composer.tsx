import { MentionTextarea } from '@/components/mention-textarea'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  buildMentions,
  type MentionAgent,
  type MentionUser,
  type PickedMention,
} from '@/lib/mentions'
import { apiErrorMessage } from '@/lib/utils'
import { type Mention } from '@/services/pinService'
import { uploadService } from '@/services/uploadService'
import { Loader2, Send, X } from 'lucide-react'
import { useState, type ClipboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

export function FeedbackComposer({
  elementText,
  onSubmit,
  onCancel,
  users,
  agents,
  canTagAgent,
  onConnectAgent,
  autoFixAvailable,
}: {
  elementText: string
  onSubmit: (
    text: string,
    imageUrl?: string,
    anonymous?: boolean,
    autoFix?: boolean,
    mentions?: Mention[],
  ) => void | Promise<void>
  onCancel: () => void
  users: MentionUser[]
  agents: MentionAgent[]
  canTagAgent: boolean
  onConnectAgent?: () => void
  // Whether the AI auto-fix opt-in can actually run for this project (editable source + owner enabled it).
  // Hidden otherwise so we never offer a control that silently no-ops.
  autoFixAvailable: boolean
}) {
  const { t } = useTranslation()
  const [value, setValue] = useState('')
  const [picked, setPicked] = useState<PickedMention[]>([])
  const [anon, setAnon] = useState(false)
  // Opt-in (off by default): let the AI auto-fix this feedback without a human kicking it off.
  const [autoFix, setAutoFix] = useState(false)
  const [attached, setAttached] = useState<{ key: string; url: string }[]>([])
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const canSubmit = !!value.trim() || attached.length > 0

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

  const submit = async () => {
    if (submitting) return
    // Offline: fail loudly and keep the draft so nothing is silently lost — the user can retry once back online.
    if (!navigator.onLine) {
      toast.error(t('publicPreview.composer.offline'))
      return
    }
    setSubmitting(true)
    try {
      await onSubmit(
        value,
        attached.map((a) => a.key).join('\n') || undefined,
        anon || undefined,
        autoFix || undefined,
        buildMentions(value, picked),
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">
          {t('publicPreview.composer.title')}
        </span>
        <button
          onClick={onCancel}
          className="text-muted-foreground hover:text-foreground cursor-pointer">
          <X className="size-3.5" />
        </button>
      </div>
      {elementText && (
        <p className="text-muted-foreground truncate text-xs italic">
          “{elementText}”
        </p>
      )}
      <MentionTextarea
        autoFocus
        value={value}
        onChange={setValue}
        mentions={picked}
        onMentionsChange={setPicked}
        users={users}
        agents={agents}
        canTagAgent={canTagAgent}
        onConnectAgent={onConnectAgent}
        onPaste={(e) => void handlePaste(e)}
        onSubmitShortcut={() => {
          if (canSubmit) void submit()
        }}
        placeholder={t('publicPreview.composer.placeholder')}
        className="max-h-44 min-h-20 resize-none text-sm"
      />
      {(attached.length > 0 || uploading) && (
        <div className="flex flex-wrap items-center gap-2">
          {attached.map((img, i) => (
            <div key={img.key} className="relative">
              <img
                src={img.url}
                alt={t('common.imageNth', { n: i + 1 })}
                className="size-14 rounded-md border object-cover"
              />
              <button
                onClick={() => setAttached((a) => a.filter((_, j) => j !== i))}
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
      <label className="text-muted-foreground flex cursor-pointer items-center gap-1.5 text-[11px]">
        <Checkbox
          checked={anon}
          onCheckedChange={(v) => setAnon(v === true)}
          className="size-3.5"
        />
        {t('publicPreview.composer.pinAnon')}
      </label>
      {autoFixAvailable && (
        <label className="text-muted-foreground flex cursor-pointer items-center gap-1.5 text-[11px]">
          <Checkbox
            checked={autoFix}
            onCheckedChange={(v) => setAutoFix(v === true)}
            className="size-3.5"
          />
          {t('publicPreview.composer.pinAutoFix')}
        </label>
      )}
      <div className="flex items-center justify-between">
        <span className="text-muted-foreground text-[11px]">
          {t('publicPreview.composer.sendShortcut')}
        </span>
        <Button
          size="sm"
          disabled={!canSubmit || uploading || submitting}
          onClick={() => void submit()}>
          {submitting ? <Loader2 className="animate-spin" /> : <Send />}
          {t('publicPreview.composer.submit')}
        </Button>
      </div>
    </div>
  )
}
