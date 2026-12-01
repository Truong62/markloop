import { MentionText } from '@/components/mention-text'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Mention } from '@/services/pinService'
import { MessageCircleQuestion } from 'lucide-react'
import { useTranslation } from 'react-i18next'

// Shown in the pin drawer when pin.aiStatus === 'NEEDS_INFO': the agent posted a
// clarifying question and paused. Surfaces that question and points the reviewer at
// the reply box. Posting a reply flips the pin back to QUEUED on the server, which
// arrives via realtime / the drawer's refetch-on-send — no extra wiring needed here.
export function AiQuestionBanner({
  question,
  mentions,
  onReply,
  className,
}: {
  question?: string | null
  mentions?: Mention[] | null
  onReply: () => void
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <div
      className={cn(
        'rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2.5',
        className,
      )}>
      <div className="flex items-center gap-1.5">
        <MessageCircleQuestion className="size-3.5 shrink-0 text-amber-600" />
        <span className="text-foreground text-xs font-medium">
          {t('publicPreview.aiNeedsInfoTitle')}
        </span>
      </div>
      {question ? (
        <MentionText
          text={question}
          mentions={mentions}
          className="text-muted-foreground mt-1.5 block text-xs leading-relaxed"
        />
      ) : (
        <p className="text-muted-foreground mt-1.5 text-xs leading-relaxed">
          {t('publicPreview.aiNeedsInfoHintEmpty')}
        </p>
      )}
      <Button size="xs" variant="outline" className="mt-2" onClick={onReply}>
        {t('publicPreview.aiNeedsInfoCta')}
      </Button>
    </div>
  )
}
