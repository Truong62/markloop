import { cn } from '@/lib/utils'
import { useTranslation } from 'react-i18next'

// AI summary comments are formatted by the server as exactly two lines:
//   Understood: <interpretation of the feedback>
//   Applied: <summary of the change>
const INTERPRETATION =
  /^\s*Understood:\s*([\s\S]*?)\r?\nApplied:\s*([\s\S]*?)\s*$/

// Shared parser: returns the two parts when the text matches the contract, else null.
// Callers reuse this to render the structured callout or a short "Applied"-only summary.
export function parseInterpretation(
  text: string,
): { understood: string; applied: string } | null {
  const m = INTERPRETATION.exec(text)
  if (!m) return null
  return { understood: m[1].trim(), applied: m[2].trim() }
}

// When both labels are present, render a structured two-row callout so the
// reviewer can quickly separate what the AI understood from what it changed.
// Any other text (older comments, free-form notes) falls back to raw text.
export function AiInterpretation({
  text,
  className,
}: {
  text: string
  className?: string
}) {
  const { t } = useTranslation()
  const parsed = parseInterpretation(text)

  if (!parsed) {
    return (
      <p
        className={cn(
          'text-muted-foreground text-xs leading-relaxed',
          className,
        )}>
        {text}
      </p>
    )
  }

  return (
    <div className={cn('flex flex-col gap-1.5 text-xs', className)}>
      <div className="flex gap-1.5">
        <span className="text-muted-foreground/70 shrink-0 font-medium">
          {t('comment.understood')}
        </span>
        <span className="text-foreground min-w-0 leading-relaxed">
          {parsed.understood}
        </span>
      </div>
      <div className="flex gap-1.5">
        <span className="text-muted-foreground/70 shrink-0 font-medium">
          {t('comment.appliedLabel')}
        </span>
        <span className="text-muted-foreground min-w-0 leading-relaxed">
          {parsed.applied}
        </span>
      </div>
    </div>
  )
}
