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
import { apiErrorMessage, slugify } from '@/lib/utils'
import { workspaceService } from '@/services/workspaceService'
import { Loader2, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

export function CreateWorkspaceDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  onCreated?: () => void | Promise<void>
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const submit = async () => {
    const trimmed = name.trim()
    if (!trimmed || submitting) return
    setSubmitting(true)
    const base = slugify(trimmed) || 'workspace'
    try {
      let created
      for (let i = 0; i < 6; i++) {
        const slug = i === 0 ? base : `${base}-${i + 1}`
        try {
          created = await workspaceService.create({ name: trimmed, slug })
          break
        } catch (err) {
          const status = (err as { response?: { status?: number } })?.response
            ?.status
          if (status === 422 && i < 5) continue
          throw err
        }
      }
      if (!created) throw new Error('slug')
      onOpenChange(false)
      setName('')
      await onCreated?.()
      navigate(`/workspaces/${created.id}`)
    } catch (err) {
      toast.error(apiErrorMessage(err, t('workspaceCreate.failed')))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('workspaceCreate.title')}</DialogTitle>
          <DialogDescription>{t('workspaceCreate.desc')}</DialogDescription>
        </DialogHeader>

        <Input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void submit()
          }}
          placeholder={t('workspaceCreate.placeholder')}
        />

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => void submit()}
            disabled={submitting || !name.trim()}>
            {submitting ? <Loader2 className="animate-spin" /> : <Plus />}
            {submitting
              ? t('workspaceCreate.creating')
              : t('workspaceCreate.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
