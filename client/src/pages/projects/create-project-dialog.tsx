import { AiPublishGuide } from '@/components/ai-publish-guide'
import {
  SharePrototypePopup,
  type CreatedProject,
} from '@/components/share-prototype-popup'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useUpgrade } from '@/contexts/upgrade-context'
import {
  compileScss,
  isBundleFile,
  splitBundle,
  type PickedFile,
  type StyleLang,
} from '@/lib/bundle-html'
import { apiErrorMessage, cn, slugify } from '@/lib/utils'
import {
  projectService,
  type CreateProjectPayload,
  type ProjectSourceType,
} from '@/services/projectService'
import { type Workspace } from '@/services/workspaceService'
import {
  ArrowRight,
  Code2,
  Globe,
  Link2,
  Loader2,
  Plus,
  Sparkles,
  Terminal,
  Upload,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

type ImportMode = 'url' | 'upload' | 'paste' | 'ai'

const PROTO_SAMPLES = [
  'prototype.lovable.app',
  'prototype.vercel.app',
  'make.figma.com/…',
  'v0.app/…',
]

export function CreateProjectDialog({
  open,
  onOpenChange,
  source,
  onSourceChange,
  workspaces,
  onCreated,
  defaultWorkspaceId,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  source: ProjectSourceType
  onSourceChange: (s: ProjectSourceType) => void
  workspaces: Workspace[]
  onCreated: () => void | Promise<void>
  defaultWorkspaceId?: string
}) {
  const { handleQuotaError } = useUpgrade()
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [url, setUrl] = useState('')
  const [html, setHtml] = useState('')
  const [css, setCss] = useState('')
  const [cssLang, setCssLang] = useState<StyleLang>('css')
  const [importMode, setImportMode] = useState<ImportMode>(
    source === 'URL' ? 'url' : source === 'AI' ? 'ai' : 'upload',
  )
  const [dragOver, setDragOver] = useState(false)
  const [bundleFiles, setBundleFiles] = useState<string[]>([])
  const [workspaceId, setWorkspaceId] = useState<string>(
    defaultWorkspaceId ?? 'none',
  )
  const [submitting, setSubmitting] = useState(false)
  const [shareProject, setShareProject] = useState<CreatedProject | null>(null)
  const [phIdx, setPhIdx] = useState(0)
  const [urlFocused, setUrlFocused] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { t } = useTranslation()

  const showFalling = !url && !urlFocused
  useEffect(() => {
    if (!showFalling) return
    const id = setInterval(
      () => setPhIdx((i) => (i + 1) % PROTO_SAMPLES.length),
      2500,
    )
    return () => clearInterval(id)
  }, [showFalling])

  const selectMode = (mode: ImportMode) => {
    setImportMode(mode)
    onSourceChange(mode === 'url' ? 'URL' : mode === 'ai' ? 'AI' : 'HTML')
  }

  const onNameChange = (v: string) => {
    setName(v)
    if (!slugTouched) setSlug(slugify(v))
  }

  const onPickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? [])
    e.target.value = ''
    void ingestFiles(selected)
  }

  const ingestFiles = async (selected: File[]) => {
    if (selected.length === 0) return

    const accepted = selected.filter((f) => isBundleFile(f.name))
    if (accepted.length === 0) {
      toast.error(t('projects.toast.onlyFiles'))
      return
    }
    if (!accepted.some((f) => /\.html?$/i.test(f.name))) {
      toast.error(t('projects.toast.needHtmlFile'))
      return
    }

    const picked: PickedFile[] = await Promise.all(
      accepted.map(async (f) => ({ name: f.name, text: await f.text() })),
    )
    try {
      const bundle = await splitBundle(picked)
      setHtml(bundle.html)
      setCss(bundle.scss ?? bundle.css)
      setCssLang(bundle.cssLang)
      setBundleFiles(accepted.map((f) => f.name))
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t('projects.toast.splitFail'),
      )
      return
    }

    const htmlName = accepted.find((f) => /\.html?$/i.test(f.name))?.name
    if (!name.trim() && htmlName) {
      onNameChange(htmlName.replace(/\.html?$/i, ''))
    }
  }

  const submit = async () => {
    if (!name.trim() || !slug.trim()) {
      toast.error(t('projects.toast.nameSlug'))
      return
    }
    const base = {
      name: name.trim(),
      slug: slug.trim(),
      // Always private on create; the share popup afterwards nudges going public.
      visibility: 'PRIVATE' as const,
      workspaceId: workspaceId === 'none' ? null : workspaceId,
    }
    let payload: CreateProjectPayload
    if (importMode === 'ai') {
      payload = { ...base, sourceType: 'AI' }
    } else if (importMode === 'url') {
      if (!url.trim()) return toast.error(t('projects.toast.needUrl'))
      payload = { ...base, sourceType: 'URL', prototypeUrl: url.trim() }
    } else {
      if (!html.trim()) return toast.error(t('projects.toast.needHtml'))

      let compiledCss: string | null = null
      let scssSource: string | null = null
      if (css.trim()) {
        try {
          compiledCss = cssLang === 'scss' ? await compileScss(css) : css
          scssSource = cssLang === 'scss' ? css : null
        } catch (err) {
          return toast.error(
            err instanceof Error ? err.message : t('projects.toast.scssFail'),
          )
        }
      }
      payload = {
        ...base,
        sourceType: 'HTML',
        html,
        css: compiledCss,
        scss: scssSource,
        cssLang: css.trim() ? cssLang : null,
      }
    }

    setSubmitting(true)
    try {
      const created = await projectService.create(payload)
      onOpenChange(false)
      await onCreated()
      // Congrats + share popup (slides up). User can go public & copy the link,
      // or dismiss to stay private — changeable later in Settings.
      setShareProject({
        id: created.id,
        slug: created.slug,
        visibility: created.visibility,
      })
    } catch (err) {
      if (handleQuotaError(err)) {
        onOpenChange(false)
      } else {
        toast.error(apiErrorMessage(err, t('projects.toast.createFail')))
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="top-[6vh] translate-y-0 sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{t('projects.dialog.title')}</DialogTitle>
            <DialogDescription>{t('projects.dialog.desc')}</DialogDescription>
          </DialogHeader>

          <div className="-mx-2 grid max-h-[74vh] scrollbar-gutter-stable gap-4 overflow-y-auto px-2">
            <div className="grid gap-2">
              <p className="text-muted-foreground text-xs font-medium">
                {t('projects.dialog.chooseSource')}
              </p>
              <div className="grid divide-y overflow-hidden rounded-xl border md:grid-cols-2 md:divide-x md:divide-y-0">
                <button
                  type="button"
                  onClick={() => selectMode('ai')}
                  className={cn(
                    'flex cursor-pointer flex-col items-start gap-3 p-4 text-left transition-colors',
                    importMode === 'ai'
                      ? 'bg-brand-muted/60 ring-primary/50 ring-1 ring-inset'
                      : 'hover:bg-muted/50',
                  )}>
                  <div className="flex -space-x-2">
                    {[Terminal, Code2, Sparkles].map((Icon, i) => (
                      <span
                        key={i}
                        className="bg-background flex size-8 items-center justify-center rounded-full border shadow-sm">
                        <Icon className="size-4" />
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">
                      {t('projects.dialog.codebaseHeadline')}
                    </span>
                    <span className="bg-primary text-primary-foreground animate-shimmer rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase">
                      {t('projects.dialog.recommended')}
                    </span>
                  </div>
                  <code className="bg-background text-muted-foreground w-full truncate rounded-md border px-2.5 py-2 font-mono text-[11px]">
                    claude mcp add markloop …
                  </code>
                  <span className="text-muted-foreground text-xs">
                    {t('projects.dialog.codebaseTitle')}
                  </span>
                </button>

                <div
                  onClick={() => selectMode('url')}
                  className={cn(
                    'flex cursor-pointer flex-col items-start gap-3 p-4 transition-colors',
                    importMode === 'url'
                      ? 'bg-brand-muted/60 ring-primary/50 ring-1 ring-inset'
                      : 'hover:bg-muted/50',
                  )}>
                  <div className="flex -space-x-2">
                    {[Globe, Link2].map((Icon, i) => (
                      <span
                        key={i}
                        className="bg-background flex size-8 items-center justify-center rounded-full border shadow-sm">
                        <Icon className="size-4" />
                      </span>
                    ))}
                  </div>
                  <span className="text-sm font-semibold">
                    {t('projects.dialog.webHeadline')}
                  </span>
                  <div className="relative w-full">
                    <Input
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      onFocus={() => {
                        setUrlFocused(true)
                        selectMode('url')
                      }}
                      onBlur={() => setUrlFocused(false)}
                      placeholder={
                        showFalling ? '' : t('projects.dialog.urlPlaceholder')
                      }
                      className="pr-10"
                    />
                    {showFalling && (
                      <div className="pointer-events-none absolute inset-y-0 left-3 flex items-center overflow-hidden">
                        <span
                          key={phIdx}
                          className="text-muted-foreground animate-drop-in text-sm">
                          {PROTO_SAMPLES[phIdx]}
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      aria-label="Go"
                      onClick={(e) => {
                        e.stopPropagation()
                        if (url.trim()) void submit()
                      }}
                      className="text-muted-foreground hover:text-foreground absolute inset-y-0 right-2 flex cursor-pointer items-center">
                      <ArrowRight className="size-4" />
                    </button>
                  </div>
                  <span className="text-muted-foreground text-xs">
                    {t('projects.dialog.webSupports')}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-center gap-2">
                <span className="text-muted-foreground text-xs">
                  {t('projects.dialog.orPrefix')}
                </span>
                <button
                  type="button"
                  onClick={() => selectMode('upload')}
                  className={cn(
                    'cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    importMode === 'upload'
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}>
                  {t('projects.dialog.tabUpload')}
                </button>
                <button
                  type="button"
                  onClick={() => selectMode('paste')}
                  className={cn(
                    'cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    importMode === 'paste'
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}>
                  {t('projects.dialog.tabPaste')}
                </button>
              </div>
            </div>

            {importMode === 'upload' && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".html,.htm,.css,.scss,.sass,text/html,text/css"
                  className="hidden"
                  onChange={onPickFile}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault()
                    setDragOver(true)
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setDragOver(false)
                    void ingestFiles(Array.from(e.dataTransfer.files))
                  }}
                  className={
                    'flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed py-10 transition-colors ' +
                    (dragOver
                      ? 'border-primary bg-brand-muted'
                      : 'hover:border-primary/50 hover:bg-muted/50')
                  }>
                  <Upload className="text-muted-foreground size-6" />
                  <span className="text-sm font-medium">
                    {t('projects.dialog.dropTitle')}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {t('projects.dialog.dropHint')}
                  </span>
                </button>
                {bundleFiles.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {bundleFiles.map((f) => (
                      <span
                        key={f}
                        className="bg-muted rounded-md px-2 py-1 font-mono text-xs">
                        {f}
                      </span>
                    ))}
                  </div>
                )}
              </>
            )}

            {importMode === 'paste' && (
              <div className="grid gap-3 md:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="proj-html">{t('projects.dialog.html')}</Label>
                  <Textarea
                    id="proj-html"
                    value={html}
                    onChange={(e) => setHtml(e.target.value)}
                    placeholder="<!doctype html> …"
                    className="[&::-webkit-scrollbar-thumb]:bg-border h-56 resize-none scrollbar-gutter-stable overflow-auto rounded-lg font-mono text-xs [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:rounded-full"
                  />
                </div>
                <div className="grid gap-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="proj-css">{t('projects.dialog.css')}</Label>
                    <div className="flex gap-1">
                      {(['css', 'scss'] as const).map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => setCssLang(lang)}
                          className={
                            'rounded-md px-2.5 py-1 text-xs font-medium uppercase transition-colors ' +
                            (cssLang === lang
                              ? 'bg-brand-muted text-accent-foreground'
                              : 'text-muted-foreground hover:bg-muted')
                          }>
                          {lang}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Textarea
                    id="proj-css"
                    value={css}
                    onChange={(e) => setCss(e.target.value)}
                    placeholder={
                      cssLang === 'scss'
                        ? '$brand: #3b5bff;\n.btn { background: $brand; }'
                        : '.btn { background: #3b5bff; }'
                    }
                    className="[&::-webkit-scrollbar-thumb]:bg-border h-56 resize-none scrollbar-gutter-stable overflow-auto rounded-lg font-mono text-xs [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:rounded-full"
                  />
                </div>
              </div>
            )}

            {importMode === 'ai' && (
              <div className="grid gap-2">
                <p className="text-muted-foreground text-xs leading-relaxed">
                  {t('projects.dialog.aiNote')}
                </p>
                <AiPublishGuide />
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="proj-name">{t('projects.dialog.name')}</Label>
                <Input
                  id="proj-name"
                  value={name}
                  onChange={(e) => onNameChange(e.target.value)}
                  placeholder={t('projects.dialog.namePlaceholder')}
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="proj-slug">{t('projects.dialog.slug')}</Label>
                <Input
                  id="proj-slug"
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true)
                    setSlug(slugify(e.target.value))
                  }}
                  placeholder="acme-pricing"
                  className="font-mono"
                />
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label>{t('projects.dialog.workspace')}</Label>
              <Select value={workspaceId} onValueChange={setWorkspaceId}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">
                    {t('projects.dialog.workspaceNone')}
                  </SelectItem>
                  {workspaces.map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      {w.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={() => void submit()} disabled={submitting}>
              {submitting ? <Loader2 className="animate-spin" /> : <Plus />}
              {t('projects.dialog.submit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SharePrototypePopup
        project={shareProject}
        onClose={() => setShareProject(null)}
        onChanged={onCreated}
      />
    </>
  )
}
