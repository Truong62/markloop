import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Loader2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

export function SaveBar({
  visible,
  saving,
  shakeKey = 0,
  onSave,
  onDiscard,
}: {
  visible: boolean
  saving?: boolean
  shakeKey?: number
  onSave: () => void
  onDiscard: () => void
}) {
  const { t } = useTranslation()
  const [shaking, setShaking] = useState(false)
  const prevShakeKey = useRef(shakeKey)
  const prevVisible = useRef(visible)

  useEffect(() => {
    const justShown = visible && !prevVisible.current
    prevVisible.current = visible
    if (shakeKey !== prevShakeKey.current) {
      prevShakeKey.current = shakeKey
      if (visible && !justShown) setShaking(true)
    }
  }, [shakeKey, visible])

  return (
    <div
      className={cn(
        'pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-4 transition-all duration-200',
        visible
          ? 'translate-y-0 opacity-100'
          : '-translate-y-4 opacity-0 **:pointer-events-none!',
      )}
      aria-hidden={!visible}>
      <div
        onAnimationEnd={() => setShaking(false)}
        className={cn(
          'bg-foreground text-background pointer-events-auto flex w-full max-w-2xl items-center justify-between gap-4 rounded-xl px-4 py-2.5 shadow-lg',
          shaking && 'animate-shake',
        )}>
        <p className="text-sm font-medium">
          {t('projectDetail.settings.unsavedDesc')}
        </p>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            className="hover:bg-background/15 hover:text-background text-background/90"
            disabled={saving}
            onClick={onDiscard}>
            {t('projectDetail.settings.discard')}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={saving}
            onClick={onSave}>
            {saving && <Loader2 className="animate-spin" />}
            {t('common.saveChanges')}
          </Button>
        </div>
      </div>
    </div>
  )
}
