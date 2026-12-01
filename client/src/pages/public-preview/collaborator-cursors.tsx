import type { RemoteCursor } from '@/hooks/useRealtime'
import { hueFromId } from '@/lib/utils'
import { MousePointer2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function CollaboratorCursors({
  cursors,
}: {
  cursors: Record<string, RemoteCursor>
}) {
  const { t } = useTranslation()
  return (
    <div className="pointer-events-none absolute inset-0 z-40">
      {Object.values(cursors).map((c) => {
        const color = `hsl(${hueFromId(c.user.userId ?? c.user.clientId)} 70% 45%)`
        return (
          <div
            key={c.user.clientId}
            className="absolute transition-transform duration-75 ease-linear"
            style={{ transform: `translate(${c.x}px, ${c.y}px)` }}>
            <MousePointer2
              className="size-4 drop-shadow"
              style={{ color, fill: color }}
            />
            <span
              className="ml-3 rounded px-1.5 py-0.5 text-[10px] font-medium text-white shadow"
              style={{ background: color }}>
              {c.user.name || t('projectDetail.guest')}
            </span>
          </div>
        )
      })}
    </div>
  )
}
