import { cn } from '@/lib/utils'
import { prototypeUrl } from '@/services/pinService'

export function PrototypeThumb({
  projectId,
  className,
}: {
  projectId: string
  className?: string
}) {
  return (
    <iframe
      src={prototypeUrl(projectId)}
      title=""
      aria-hidden
      tabIndex={-1}
      loading="lazy"
      scrolling="no"
      sandbox="allow-scripts allow-same-origin"
      className={cn(
        'pointer-events-none absolute top-0 left-0 origin-top-left border-0 bg-white',
        className,
      )}
      style={{ width: '400%', height: '400%', transform: 'scale(0.25)' }}
    />
  )
}
