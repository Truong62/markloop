import { segmentText, type Mention } from '@/lib/mentions'
import { cn } from '@/lib/utils'

// Render feedback/reply text, turning @mention tokens into chips.
export function MentionText({
  text,
  mentions,
  className,
}: {
  text: string
  mentions?: Mention[] | null
  className?: string
}) {
  const segments = segmentText(text, mentions)
  return (
    <span className={cn('whitespace-pre-wrap', className)}>
      {segments.map((seg, i) =>
        seg.mention ? (
          <span
            key={i}
            className={cn(
              'text-primary bg-primary/10 rounded px-1 font-medium',
              seg.mention.type === 'agent' &&
                'bg-violet-500/10 text-violet-600 dark:text-violet-400',
            )}>
            {seg.text}
          </span>
        ) : (
          <span key={i}>{seg.text}</span>
        ),
      )}
    </span>
  )
}
