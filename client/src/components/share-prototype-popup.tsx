import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { apiErrorMessage } from '@/lib/utils'
import { projectService } from '@/services/projectService'
import { CheckCircle2, Copy, Globe, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

export type CreatedProject = {
  id: string
  slug: string
  visibility: 'PRIVATE' | 'PUBLIC'
}

export function SharePrototypePopup({
  project,
  onClose,
  onChanged,
}: {
  project: CreatedProject | null
  onClose: () => void
  onChanged: () => void | Promise<void>
}) {
  const { t } = useTranslation()
  const [isPublic, setIsPublic] = useState(project?.visibility === 'PUBLIC')
  const [busy, setBusy] = useState(false)

  if (!project) return null

  const shareUrl = `${window.location.origin}/p/${project.slug}`

  const copy = async () => {
    await navigator.clipboard.writeText(shareUrl)
    toast.success(t('projects.toast.copied'))
  }

  const makePublic = async () => {
    setBusy(true)
    try {
      await projectService.update(project.id, { visibility: 'PUBLIC' })
      setIsPublic(true)
      await navigator.clipboard.writeText(shareUrl)
      toast.success(t('projects.shareCreated.madePublic'))
      await onChanged()
    } catch (err) {
      toast.error(
        apiErrorMessage(err, t('projects.shareCreated.makePublicFail')),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="animate-in slide-in-from-bottom-5 fade-in fixed right-4 bottom-4 z-50 w-[360px] max-w-[calc(100vw-2rem)] duration-300">
      <div className="bg-background flex flex-col gap-3 rounded-xl border p-4 shadow-lg">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/10">
              <CheckCircle2 className="size-4 text-emerald-500" />
            </span>
            <div>
              <p className="text-sm font-medium">
                {t('projects.shareCreated.title')}
              </p>
              <p className="text-muted-foreground text-xs">
                {t('projects.shareCreated.desc')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground -mt-1 shrink-0">
            <X className="size-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Input
            readOnly
            value={shareUrl}
            onFocus={(e) => e.currentTarget.select()}
            className="h-8 font-mono text-xs"
          />
          <Button
            size="icon"
            variant="outline"
            className="size-8 shrink-0"
            onClick={() => void copy()}
            disabled={!isPublic}
            aria-label={t('projects.shareCreated.copyLink')}>
            <Copy className="size-4" />
          </Button>
        </div>

        {isPublic ? (
          <p className="text-muted-foreground text-xs">
            {t('projects.shareCreated.nowPublic')}
          </p>
        ) : (
          <div className="flex items-center gap-2">
            <Button
              className="flex-1"
              size="sm"
              onClick={() => void makePublic()}
              disabled={busy}>
              <Globe className="size-4" />
              {t('projects.shareCreated.makePublic')}
            </Button>
            <Button variant="ghost" size="sm" onClick={onClose}>
              {t('projects.shareCreated.keepPrivate')}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
