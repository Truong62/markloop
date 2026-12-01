import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useUpgrade } from '@/contexts/upgrade-context'
import { compileScss, type StyleLang } from '@/lib/bundle-html'
import { apiErrorMessage, cn } from '@/lib/utils'
import { type Pin, type PinStatus } from '@/services/pinService'
import { projectService } from '@/services/projectService'
import { versionService } from '@/services/versionService'
import { Copy, Download, GitBranch, Loader2, MessageSquare } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { findElementRange } from './element-finder'
import { PinStatusBadge } from './pin-status-badge'

const ACTIONABLE: PinStatus[] = ['OPEN', 'IN_PROGRESS', 'REOPENED']

export function SourceEditorDialog({
  projectId,
  pins,
  open,
  autoJumpPinId,
  onOpenChange,
  onSaved,
}: {
  projectId: string
  pins: Pin[]
  open: boolean
  autoJumpPinId?: string | null
  onOpenChange: (v: boolean) => void
  onSaved: () => void | Promise<void>
}) {
  const [html, setHtml] = useState('')
  const [css, setCss] = useState('')
  const [cssLang, setCssLang] = useState<StyleLang>('css')
  const [loadedCss, setLoadedCss] = useState('')
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const { t } = useTranslation()
  const { handleQuotaError } = useUpgrade()

  const sortedPins = useMemo(
    () =>
      [...pins].sort(
        (a, b) =>
          Number(ACTIONABLE.includes(b.status)) -
          Number(ACTIONABLE.includes(a.status)),
      ),
    [pins],
  )

  useEffect(() => {
    if (!open) return
    void (async () => {
      setLoading(true)
      try {
        const src = await projectService.getSource(projectId)
        setHtml(src.html)
        setCss(src.scss ?? src.css)
        setCssLang(src.cssLang ?? 'css')
        setLoadedCss(src.css)
      } catch (err) {
        toast.error(
          apiErrorMessage(err, t('projectDetail.editor.toastLoadFail')),
        )
        onOpenChange(false)
      } finally {
        setLoading(false)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const jumpTo = (pin: Pin) => {
    const ta = textareaRef.current
    if (!ta) return
    const hay = ta.value

    let range = pin.anchor?.selector
      ? findElementRange(hay, pin.anchor.selector)
      : null
    if (!range && pin.anchor?.elementText?.trim()) {
      const needle = pin.anchor.elementText.trim()
      let idx = hay.indexOf(needle)
      if (idx < 0) idx = hay.toLowerCase().indexOf(needle.toLowerCase())
      if (idx >= 0) range = [idx, idx + needle.length]
    }
    if (!range) {
      toast.error(t('projectDetail.editor.toastJumpNotFound'))
      return
    }

    const [start, end] = range
    ta.value = hay.slice(0, start)
    const prefixHeight = ta.scrollHeight
    ta.value = hay
    ta.focus()
    ta.setSelectionRange(start, end)
    ta.scrollTop = Math.max(0, prefixHeight - ta.clientHeight / 3)
  }

  useEffect(() => {
    if (loading || !autoJumpPinId) return
    const pin = pins.find((p) => p.id === autoJumpPinId)
    if (pin) jumpTo(pin)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, autoJumpPinId])

  const save = async () => {
    if (!html.trim()) {
      toast.error(t('projectDetail.editor.toastHtmlEmpty'))
      return
    }
    let compiledCss = ''
    let scssSource = ''
    if (css.trim()) {
      try {
        compiledCss = cssLang === 'scss' ? await compileScss(css) : css
        scssSource = cssLang === 'scss' ? css : ''
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : t('projectDetail.editor.toastScssFail'),
        )
        return
      }
    }
    setSaving(true)
    try {
      await versionService.create(projectId, {
        html,
        css: compiledCss,
        scss: scssSource,
        cssLang: css.trim() ? cssLang : undefined,
        name: name.trim() || undefined,
      })
      toast.success(t('projectDetail.editor.toastSaved'))
      onOpenChange(false)
      await onSaved()
    } catch (err) {
      if (handleQuotaError(err)) {
        onOpenChange(false)
      } else {
        toast.error(
          apiErrorMessage(err, t('projectDetail.editor.toastSaveFail')),
        )
      }
    } finally {
      setSaving(false)
    }
  }

  const exportableCss = async (): Promise<string> => {
    if (!css.trim()) return loadedCss
    try {
      return cssLang === 'scss' ? await compileScss(css) : css
    } catch {
      return loadedCss
    }
  }

  const copyCss = async () => {
    const out = await exportableCss()
    if (!out.trim()) return toast.error(t('projectDetail.editor.toastCopyNone'))
    await navigator.clipboard.writeText(out)
    toast.success(t('projectDetail.editor.toastCopied'))
  }

  const downloadCss = async () => {
    const out = await exportableCss()
    if (!out.trim())
      return toast.error(t('projectDetail.editor.toastDownloadNone'))
    const url = URL.createObjectURL(new Blob([out], { type: 'text/css' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'styles.css'
    a.click()
    URL.revokeObjectURL(url)
  }

  const hasCss = css.trim().length > 0 || loadedCss.trim().length > 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-6xl">
        <DialogHeader>
          <DialogTitle>{t('projectDetail.editor.title')}</DialogTitle>
          <DialogDescription>
            {t('projectDetail.editor.desc')}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="text-muted-foreground flex min-h-[60vh] flex-1 items-center justify-center gap-2 text-sm">
            <Loader2 className="size-4 animate-spin" />
            {t('projectDetail.editor.loadingSource')}
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto px-0.5">
            <div className="grid gap-1.5">
              <Label htmlFor="ver-name">
                {t('projectDetail.editor.versionName')}
              </Label>
              <Input
                id="ver-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('projectDetail.editor.versionNamePlaceholder')}
              />
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="ver-html">
                  {t('projectDetail.editor.html')}
                </Label>
                <Textarea
                  id="ver-html"
                  ref={textareaRef}
                  value={html}
                  onChange={(e) => setHtml(e.target.value)}
                  spellCheck={false}
                  className="h-[38vh] min-h-44 font-mono text-xs"
                />
              </div>

              <div className="grid gap-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="ver-css">
                    {t('projectDetail.editor.css')}
                  </Label>
                  <div className="flex items-center gap-2">
                    {hasCss && (
                      <>
                        <button
                          type="button"
                          onClick={() => void copyCss()}
                          title={t('projectDetail.editor.copyCss')}
                          className="text-muted-foreground hover:bg-muted flex items-center gap-1 rounded-md px-2 py-1 text-xs">
                          <Copy className="size-3.5" />
                          {t('projectDetail.editor.copyCss')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void downloadCss()}
                          title={t('projectDetail.editor.downloadCss')}
                          className="text-muted-foreground hover:bg-muted flex items-center gap-1 rounded-md px-2 py-1 text-xs">
                          <Download className="size-3.5" />
                          {t('projectDetail.editor.downloadCss')}
                        </button>
                        <span className="bg-border h-4 w-px" />
                      </>
                    )}
                    {(['css', 'scss'] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setCssLang(lang)}
                        className={cn(
                          'rounded-md px-2.5 py-1 text-xs font-medium uppercase transition-colors',
                          cssLang === lang
                            ? 'bg-brand-muted text-accent-foreground'
                            : 'text-muted-foreground hover:bg-muted',
                        )}>
                        {lang}
                      </button>
                    ))}
                  </div>
                </div>
                <Textarea
                  id="ver-css"
                  value={css}
                  onChange={(e) => setCss(e.target.value)}
                  spellCheck={false}
                  placeholder={
                    cssLang === 'scss'
                      ? '$brand: #3b5bff;\n.btn { background: $brand; }'
                      : '.btn { background: #3b5bff; }'
                  }
                  className="h-[38vh] min-h-44 font-mono text-xs"
                />
              </div>
            </div>

            <p className="text-muted-foreground text-xs leading-relaxed">
              {t('projectDetail.editor.cssHelp')}
            </p>

            {sortedPins.length > 0 && (
              <div className="flex max-h-40 flex-col rounded-lg border">
                <div className="text-muted-foreground flex items-center gap-1.5 border-b px-3 py-2 text-xs font-medium">
                  <MessageSquare className="size-3.5" />
                  {t('projectDetail.editor.feedbackCount', {
                    count: sortedPins.length,
                  })}
                </div>
                <div className="grid min-h-0 flex-1 gap-px overflow-y-auto sm:grid-cols-2">
                  {sortedPins.map((pin) => (
                    <button
                      key={pin.id}
                      type="button"
                      onClick={() => jumpTo(pin)}
                      title={t('projectDetail.editor.jumpHint')}
                      className="hover:bg-muted/50 flex w-full flex-col gap-1 border-b px-3 py-2 text-left">
                      <div className="flex items-center gap-1.5">
                        <PinStatusBadge status={pin.status} />
                      </div>
                      <p className="line-clamp-1 text-xs">{pin.text}</p>
                      {pin.anchor && (
                        <p className="text-muted-foreground truncate font-mono text-[10px]">
                          {pin.anchor.selector}
                        </p>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button onClick={() => void save()} disabled={saving || loading}>
            {saving ? <Loader2 className="animate-spin" /> : <GitBranch />}
            {t('projectDetail.editor.saveDraft')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
