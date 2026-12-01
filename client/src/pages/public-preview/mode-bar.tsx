import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { useTranslation } from 'react-i18next'
import { MODES, type Mode } from './constants'

export function ModeBar({
  mode,
  allowEdit,
  onModeChange,
}: {
  mode: Mode
  allowEdit: boolean
  onModeChange: (m: Mode) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="pointer-events-none fixed bottom-5 left-1/2 z-[60] -translate-x-1/2">
      <ToggleGroup
        type="single"
        value={mode}
        onValueChange={(v) => v && onModeChange(v as Mode)}
        className="pointer-events-auto shadow-lg">
        {MODES.filter((m) => m.value !== 'edit' || allowEdit).map((m) => (
          <Tooltip key={m.value}>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <ToggleGroupItem value={m.value} aria-label={t(m.label)}>
                  <m.icon />
                </ToggleGroupItem>
              </span>
            </TooltipTrigger>
            <TooltipContent side="top" className="flex items-center gap-1.5">
              <span>
                {t(m.label)} · {t(m.hint)}
              </span>
              {m.key && (
                <kbd className="bg-background/20 inline-flex h-4 min-w-4 items-center justify-center rounded px-1 font-mono text-[10px]">
                  {m.key}
                </kbd>
              )}
            </TooltipContent>
          </Tooltip>
        ))}
      </ToggleGroup>
    </div>
  )
}
