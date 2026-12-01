import { Button } from '@/components/ui/button'
import { UserAvatar } from '@/components/user-avatar'
import { formatDateTime, splitImages } from '@/lib/utils'
import type { Pin } from '@/services/pinService'
import { Crosshair, Image as ImageIcon, X } from 'lucide-react'
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

export function ReplayOverlay({
  pin,
  onLocate,
  onClose,
}: {
  pin: Pin
  onLocate: (selector: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const hasLive = !!pin.anchor
  const author = pin.author?.name ?? pin.authorName ?? t('projectDetail.guest')
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const goLive = () => {
    if (pin.anchor) onLocate(pin.anchor.selector)
    onClose()
  }
  return createPortal(
    <div className="fixed inset-0 z-[60] flex flex-col bg-black/70 backdrop-blur-sm">
      <div className="flex items-center gap-3 bg-neutral-900/95 px-4 py-2.5 text-white">
        <UserAvatar name={author} className="size-7" />
        <div className="min-w-0 leading-tight">
          <span className="text-sm font-semibold">{author}</span>{' '}
          <span className="text-xs text-white/60">
            {t('publicPreview.replay.pinnedHere')}
          </span>
        </div>
        {hasLive ? (
          <div className="ml-2 flex rounded-md bg-white/10 p-0.5 text-xs">
            <span className="flex items-center gap-1 rounded bg-white/20 px-2 py-1">
              <ImageIcon className="size-3.5" />{' '}
              {t('publicPreview.replay.atPin')}
            </span>
            <button
              onClick={goLive}
              className="flex cursor-pointer items-center gap-1 rounded px-2 py-1 hover:bg-white/10">
              <Crosshair className="size-3.5" /> {t('publicPreview.replay.now')}
            </button>
          </div>
        ) : (
          <span className="ml-2 inline-flex items-center gap-1 rounded bg-white/10 px-2 py-1 text-xs">
            <ImageIcon className="size-3.5" />{' '}
            {t('publicPreview.replay.imageAtPin')}
          </span>
        )}
        <span className="ml-auto text-xs text-white/60">
          {formatDateTime(pin.createdAt)}
        </span>
        <button
          onClick={onClose}
          className="cursor-pointer rounded p-1 hover:bg-white/10"
          aria-label={t('publicPreview.replay.closeEsc')}>
          <X className="size-4" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-6">
        {pin.imageUrl ? (
          <div className="flex flex-col items-center gap-3">
            {splitImages(pin.imageUrl).map((u, i) => (
              <img
                key={i}
                src={u}
                alt={t('publicPreview.replay.imageAtPinAlt', { n: i + 1 })}
                className="max-h-full max-w-full rounded-lg shadow-2xl"
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 text-center text-white/80">
            <Crosshair className="size-8 opacity-60" />
            <p className="max-w-xs text-sm">
              {hasLive
                ? t('publicPreview.replay.locating')
                : t('publicPreview.replay.noImageNoAnchor')}
            </p>
            {hasLive && (
              <Button size="sm" variant="secondary" onClick={goLive}>
                {t('publicPreview.replay.toElement')} <Crosshair />
              </Button>
            )}
          </div>
        )}
      </div>
      <div className="absolute right-6 bottom-6 max-w-sm rounded-xl bg-white p-3 text-sm shadow-2xl">
        <div className="mb-1 flex items-center gap-2">
          <UserAvatar name={author} className="size-5" />
          <span className="font-medium">{author}</span>
        </div>
        <p className="text-muted-foreground">
          {pin.text || t('publicPreview.replay.imageOnly')}
        </p>
      </div>
    </div>,
    document.body,
  )
}
