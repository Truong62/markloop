import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { apiErrorMessage } from '@/lib/utils'
import { pinService } from '@/services/pinService'
import { promptService } from '@/services/promptService'
import { useQuery } from '@tanstack/react-query'
import { Plus, Tag, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

export function PinTags({
  pinId,
  projectId,
  tags,
  canManage,
  onChanged,
}: {
  pinId: string
  projectId: string
  tags: string[] | null
  canManage?: boolean
  onChanged: () => void | Promise<void>
}) {
  const { t } = useTranslation()
  const list = tags ?? []
  const [adding, setAdding] = useState(false)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)

  // Catalog + suggestions from /prompt/signals (cached per project, shared across pins).
  // Used to show friendly labels instead of raw ids, with a tooltip explaining each tag.
  const { data: signals } = useQuery({
    queryKey: ['prompt-signals', projectId],
    queryFn: () => promptService.getSignals(projectId),
    enabled: canManage || list.length > 0,
    staleTime: 5 * 60_000,
  })

  const tagMeta = (id: string): { label: string; tip: string | null } => {
    for (const g of signals?.tagGroups ?? []) {
      const found = g.tags.find((tg) => tg.id === id)
      if (found) return { label: found.label, tip: found.tip }
    }
    return { label: id, tip: null }
  }

  const suggested =
    signals?.pins.find((p) => p.pin_id === pinId)?.suggested ?? []
  const suggestable = suggested.filter((id) => !list.includes(id))

  const commit = async (next: string[]) => {
    setBusy(true)
    try {
      await pinService.setTags(pinId, next)
      await onChanged()
    } catch (err) {
      toast.error(apiErrorMessage(err, t('pinTags.fail')))
    } finally {
      setBusy(false)
    }
  }

  const addCustom = async () => {
    const v = value.trim()
    setValue('')
    setAdding(false)
    if (!v || list.includes(v) || busy) return
    await commit([...list, v])
  }

  const remove = (tag: string) => void commit(list.filter((x) => x !== tag))

  // AI suggestions render directly as applied tags (chips with ×) — no separate "Suggested" row.
  // Auto-applied once when the pin has no tags yet; reviewer removes unwanted ones (×) or adds via "+ Add tag".
  // Hooks must run on every render (before the early return below), so guard the body instead of the hook.
  const autoApplied = useRef(false)
  useEffect(() => {
    if (autoApplied.current) return
    if (canManage && list.length === 0 && suggestable.length > 0 && !busy) {
      autoApplied.current = true
      // Defer the write so the setState inside commit() doesn't run synchronously
      // within the effect body (avoids cascading renders).
      queueMicrotask(() => void commit(suggestable))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage, list.length, suggestable.length, busy])

  if (!canManage && list.length === 0) return null

  return (
    <div className="mt-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <Tag className="text-muted-foreground size-3.5" />
        {list.map((tag) => {
          const meta = tagMeta(tag)
          const badge = (
            <Badge variant="secondary" className="gap-1 pr-1">
              {meta.label}
              {canManage && (
                <button
                  onClick={() => remove(tag)}
                  disabled={busy}
                  className="hover:text-destructive">
                  <X className="size-3" />
                </button>
              )}
            </Badge>
          )
          return meta.tip ? (
            <Tooltip key={tag}>
              <TooltipTrigger asChild>
                <span className="inline-flex">{badge}</span>
              </TooltipTrigger>
              <TooltipContent side="bottom">{meta.tip}</TooltipContent>
            </Tooltip>
          ) : (
            <span key={tag} className="inline-flex">
              {badge}
            </span>
          )
        })}
        {canManage &&
          (adding ? (
            <Input
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onBlur={() => void addCustom()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void addCustom()
                if (e.key === 'Escape') {
                  setValue('')
                  setAdding(false)
                }
              }}
              placeholder={t('pinTags.placeholder')}
              className="h-6 w-28 px-2 text-xs"
            />
          ) : (
            <button
              onClick={() => setAdding(true)}
              className="text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5 text-xs">
              <Plus className="size-3" />
              {t('pinTags.add')}
            </button>
          ))}
      </div>
    </div>
  )
}
