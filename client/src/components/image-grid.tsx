import { cn, splitImages } from '@/lib/utils'
import { useTranslation } from 'react-i18next'

export function ImageGrid({
  urls,
  className,
}: {
  urls?: string | null
  className?: string
}) {
  const { t } = useTranslation()
  const list = splitImages(urls)
  if (list.length === 0) return null
  if (list.length === 1) {
    return (
      <a
        href={list[0]}
        target="_blank"
        rel="noreferrer"
        className={cn('mt-1 block w-fit', className)}>
        <img
          src={list[0]}
          alt={t('common.attachedImage')}
          className="max-h-48 rounded-md border object-contain"
        />
      </a>
    )
  }
  return (
    <div className={cn('mt-1 grid grid-cols-2 gap-1.5', className)}>
      {list.map((u, i) => (
        <a key={i} href={u} target="_blank" rel="noreferrer" className="block">
          <img
            src={u}
            alt={t('common.imageNth', { n: i + 1 })}
            className="h-28 w-full rounded-md border object-cover"
          />
        </a>
      ))}
    </div>
  )
}
