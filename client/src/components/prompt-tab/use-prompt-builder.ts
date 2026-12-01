import type { Pin } from '@/services/pinService'
import {
  promptService,
  type BuildPromptResult,
  type PromptSignalPin,
  type PromptSignals,
} from '@/services/promptService'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { readPinTags, writePinTags } from './constants'

export function usePromptBuilder(
  projectId: string,
  pins: Pin[],
  open: boolean,
) {
  const { t } = useTranslation()

  const [signals, setSignals] = useState<PromptSignals | null>(null)
  const [selPins, setSelPins] = useState<Set<string>>(new Set())
  const [selCmts, setSelCmts] = useState<Set<string>>(new Set())
  const [pinTags, setPinTags] = useState<Record<string, string[]>>(() =>
    readPinTags(projectId),
  )
  const [result, setResult] = useState<BuildPromptResult | null>(null)
  const [building, setBuilding] = useState(false)

  useEffect(() => {
    let alive = true
    promptService
      .getSignals(projectId)
      .then((s) => {
        if (!alive) return
        setSignals(s)
        const cur = readPinTags(projectId)
        const next = { ...cur }
        let changed = false
        for (const p of s.pins) {
          if (!(p.pin_id in next) && p.auto?.length) {
            next[p.pin_id] = p.auto
            changed = true
          }
        }
        if (changed) {
          setPinTags(next)
          writePinTags(projectId, next)
        }
      })
      .catch(() => {
        if (alive) toast.error(t('projectDetail.prompt.loadFail'))
      })
    return () => {
      alive = false
    }
  }, [projectId, t])

  const persistTags = useCallback(
    (next: Record<string, string[]>) => {
      setPinTags(next)
      writePinTags(projectId, next)
    },
    [projectId],
  )

  const togglePinTag = useCallback(
    (pinId: string, tagId: string) => {
      const cur = pinTags[pinId] || []
      const next = cur.includes(tagId)
        ? cur.filter((x) => x !== tagId)
        : [...cur, tagId]
      persistTags({ ...pinTags, [pinId]: next })
    },
    [pinTags, persistTags],
  )

  const signalByPin = useMemo(() => {
    const m = new Map<string, PromptSignalPin>()
    signals?.pins.forEach((p) => m.set(p.pin_id, p))
    return m
  }, [signals])

  const tagById = useMemo(() => {
    const m = new Map<string, { label: string; tip: string }>()
    signals?.tagGroups.forEach((g) =>
      g.tags.forEach((tg) => m.set(tg.id, { label: tg.label, tip: tg.tip })),
    )
    return m
  }, [signals])

  const togglePin = (id: string) =>
    setSelPins((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const toggleCmt = (id: string) =>
    setSelCmts((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const allSelected = pins.length > 0 && selPins.size === pins.length
  const toggleAll = () =>
    setSelPins(allSelected ? new Set() : new Set(pins.map((p) => p.id)))
  const clearSel = () => {
    setSelPins(new Set())
    setSelCmts(new Set())
  }

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (!open) return
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      setBuilding(true)
      void promptService
        .build(projectId, {
          pinIds: [...selPins],
          commentIds: [...selCmts],
          pinTags,
        })
        .then(setResult)
        .catch(() => toast.error(t('projectDetail.prompt.loadFail')))
        .finally(() => setBuilding(false))
    }, 250)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [open, selPins, selCmts, pinTags, projectId, t])

  const selectedPins = useMemo(
    () => pins.filter((p) => selPins.has(p.id)),
    [pins, selPins],
  )

  return {
    signals,
    selPins,
    selCmts,
    pinTags,
    result,
    setResult,
    building,
    signalByPin,
    tagById,
    togglePin,
    toggleCmt,
    toggleAll,
    allSelected,
    clearSel,
    togglePinTag,
    selectedPins,
  }
}
