import { AiIllustration } from '@/components/empty-illustrations'
import { EmptyState } from '@/components/empty-state'
import { PromptScoreRadar } from '@/components/prompt-score-radar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import type { Pin } from '@/services/pinService'
import { Copy, ExternalLink, ListChecks, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { PinSignalBadges } from './pin-signal-badges'
import { usePromptBuilder } from './use-prompt-builder'

interface PromptTabProps {
  project: { id: string; slug: string; name: string }
  pins: Pin[]
}

export function PromptTab({ project, pins }: PromptTabProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [showAllTags, setShowAllTags] = useState(false)
  const {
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
  } = usePromptBuilder(project.id, pins, open)

  const copyPrompt = async () => {
    const text = result?.prompt || ''
    if (!text.trim()) return
    await navigator.clipboard.writeText(text)
    toast.success(t('projectDetail.prompt.copied'))
    setOpen(false)
  }

  const score = result?.score ?? null
  const tier =
    score == null
      ? null
      : score.overall >= 75
        ? {
            variant: 'success' as const,
            label: t('projectDetail.prompt.tierGood'),
          }
        : score.overall >= 50
          ? {
              variant: 'warning' as const,
              label: t('projectDetail.prompt.tierOk'),
            }
          : {
              variant: 'destructive' as const,
              label: t('projectDetail.prompt.tierBad'),
            }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium">
            {t('projectDetail.prompt.title')}
          </p>
          <p className="text-muted-foreground text-xs">
            {t('projectDetail.prompt.desc')}
          </p>
        </div>
        {pins.length > 0 && (
          <Button variant="outline" size="sm" onClick={toggleAll}>
            {allSelected
              ? t('projectDetail.prompt.clearSel')
              : t('projectDetail.prompt.selectAll')}
          </Button>
        )}
      </div>

      {pins.length === 0 ? (
        <Card className="p-0">
          <EmptyState
            illustration={<AiIllustration />}
            title={t('projectDetail.prompt.noPins')}
            description={t('projectDetail.prompt.noPinsDesc')}
            action={
              <>
                <Button asChild size="sm">
                  <Link to="/mcp">
                    <Sparkles />
                    {t('projectDetail.prompt.connectAgent')}
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link
                    to={`/p/${project.slug}`}
                    target="_blank"
                    rel="noopener noreferrer">
                    <ExternalLink />
                    {t('projectDetail.prompt.openPrototype')}
                  </Link>
                </Button>
              </>
            }
          />
        </Card>
      ) : (
        <Card className="divide-y p-0">
          {pins.map((p, i) => {
            const sig = signalByPin.get(p.id)
            return (
              <div key={p.id} className="flex gap-3 p-3">
                <Checkbox
                  className="mt-1"
                  checked={selPins.has(p.id)}
                  onCheckedChange={() => togglePin(p.id)}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-muted-foreground text-xs">
                      #{i + 1}
                    </span>
                    <span className="truncate text-sm">
                      {p.text || t('projectDetail.prompt.imageOnly')}
                    </span>
                  </div>
                  {sig && <PinSignalBadges sig={sig} />}

                  {p.comments.length > 0 && (
                    <div className="mt-2 space-y-1 border-l pl-3">
                      {p.comments.map((c) => (
                        <label
                          key={c.id}
                          className="text-muted-foreground flex cursor-pointer items-start gap-2 text-xs">
                          <Checkbox
                            className="mt-0.5 size-3.5"
                            checked={selCmts.has(c.id)}
                            onCheckedChange={() => toggleCmt(c.id)}
                          />
                          <span>
                            <b className="text-foreground">
                              {c.author?.name ||
                                c.authorName ||
                                t('projectDetail.guest')}
                            </b>
                            : {c.text}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </Card>
      )}

      {selPins.size + selCmts.size > 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center">
          <Card className="pointer-events-auto flex flex-row items-center gap-3 px-4 py-2.5 shadow-lg">
            <span className="text-muted-foreground text-sm">
              {t('projectDetail.prompt.selectedCount', {
                pins: selPins.size,
                comments: selCmts.size,
              })}
            </span>
            <Button variant="ghost" size="sm" onClick={clearSel}>
              {t('projectDetail.prompt.clearSel')}
            </Button>
            <Button size="sm" onClick={() => setOpen(true)}>
              <ListChecks /> {t('projectDetail.prompt.buildBtn')}
            </Button>
          </Card>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex h-[90vh] max-w-6xl flex-col gap-4 overflow-hidden">
          <DialogHeader>
            <DialogTitle>{t('projectDetail.prompt.dialogTitle')}</DialogTitle>
            <DialogDescription>
              {t('projectDetail.prompt.dialogDesc', {
                count: result?.prompt.length ?? 0,
              })}
            </DialogDescription>
          </DialogHeader>

          <div className="-mx-1 grid min-h-0 flex-1 gap-4 overflow-y-auto px-1 lg:grid-cols-[minmax(0,2fr)_minmax(360px,3fr)] lg:overflow-hidden">
            <Textarea
              className="max-h-[60vh] min-h-[40vh] resize-none font-mono text-xs leading-relaxed lg:h-full lg:max-h-none lg:min-h-0"
              value={result?.prompt ?? ''}
              onChange={(e) =>
                setResult((r) => (r ? { ...r, prompt: e.target.value } : r))
              }
              spellCheck={false}
              placeholder={building ? '…' : ''}
            />

            <div className="space-y-4 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
              {score && tier && (
                <PromptScoreRadar
                  score={score}
                  weakest={result?.weakest}
                  hint={result?.hint}
                  tier={{
                    label: tier.label,
                    level:
                      score.overall >= 75
                        ? 'good'
                        : score.overall >= 50
                          ? 'ok'
                          : 'bad',
                  }}
                />
              )}

              {selectedPins.map((p) => {
                const sig = signalByPin.get(p.id)
                const cur = pinTags[p.id] || []
                const suggested = sig?.suggested ?? []
                const shown = showAllTags
                  ? (signals?.tagGroups.flatMap((g) =>
                      g.tags.map((tg) => tg.id),
                    ) ?? [])
                  : Array.from(new Set([...suggested, ...cur]))
                const pinScore = result?.perPin?.[p.id]
                return (
                  <div key={p.id} className="rounded-lg border p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-muted-foreground min-w-0 flex-1 truncate text-xs">
                        {p.text || t('projectDetail.prompt.imageOnly')}
                      </span>
                      {pinScore != null && (
                        <Badge
                          variant={
                            pinScore >= 75
                              ? 'success'
                              : pinScore >= 50
                                ? 'warning'
                                : 'destructive'
                          }
                          className="shrink-0 tabular-nums">
                          {pinScore}
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {shown.map((id) => {
                        const tg = tagById.get(id)
                        if (!tg) return null
                        const on = cur.includes(id)
                        return (
                          <button
                            key={id}
                            type="button"
                            title={tg.tip}
                            onClick={() => togglePinTag(p.id, id)}
                            className={cn(
                              'rounded-full border px-2.5 py-1 text-xs transition-colors',
                              on
                                ? 'bg-primary text-primary-foreground border-primary'
                                : 'hover:bg-muted',
                            )}>
                            {tg.label}
                          </button>
                        )
                      })}
                    </div>
                    <button
                      type="button"
                      className="text-muted-foreground mt-2 text-xs underline-offset-2 hover:underline"
                      onClick={() => setShowAllTags((v) => !v)}>
                      {showAllTags
                        ? t('projectDetail.prompt.onlySuggested')
                        : t('projectDetail.prompt.pickOther')}
                    </button>
                  </div>
                )
              })}
            </div>
          </div>

          <DialogFooter>
            <Button
              onClick={() => void copyPrompt()}
              disabled={!result?.prompt}>
              <Copy /> {t('projectDetail.prompt.copyBtn')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
