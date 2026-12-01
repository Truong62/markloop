import { ConfirmDialog } from '@/components/confirm-dialog'
import { SaveBar } from '@/components/save-bar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useUpgrade } from '@/contexts/upgrade-context'
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard'
import { queryKeys } from '@/lib/query-keys'
import { apiErrorMessage } from '@/lib/utils'
import { billingService } from '@/services/billingService'
import {
  projectService,
  type Project,
  type UpdateProjectPayload,
} from '@/services/projectService'
import { useQuery } from '@tanstack/react-query'
import {
  Crown,
  Globe,
  Lock,
  ShieldCheck,
  SquareTerminal,
  Stamp,
  Zap,
  ZapOff,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { MembersCard } from './members-card'
import { VisibilityCard } from './visibility-card'

type Draft = {
  name: string
  visibility: Project['visibility']
  allowAutoFix: boolean
  autoApprove: boolean
}

const toDraft = (p: Project): Draft => ({
  name: p.name,
  visibility: p.visibility,
  allowAutoFix: p.allowAutoFix,
  autoApprove: p.autoApprove,
})

export function SettingsTab({
  project,
  isOwner,
  currentUserId,
  onChanged,
}: {
  project: Project
  isOwner: boolean
  currentUserId?: string
  onChanged: () => void | Promise<void>
}) {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const { showUpgrade } = useUpgrade()

  const [draft, setDraft] = useState<Draft>(() => toDraft(project))
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // Auto-fix is a paid feature. Lock the UI when the plan lacks canUseAiFix (the server also blocks it
  // in the MCP flow, so showing Disabled here matches real behavior). Assume allowed until data loads to
  // avoid flashing "locked" for paying users. Workspace projects resolve the sub by workspace → separate query key.
  const { data: subscription } = useQuery({
    queryKey: project.workspaceId
      ? [...queryKeys.subscription(), project.workspaceId]
      : queryKeys.subscription(),
    queryFn: () =>
      billingService.getSubscription(project.workspaceId ?? undefined),
  })
  const canUseAiFix = subscription?.features.canUseAiFix ?? true

  const [syncedAt, setSyncedAt] = useState(project.updatedAt)
  if (syncedAt !== project.updatedAt) {
    setSyncedAt(project.updatedAt)
    setDraft(toDraft(project))
  }

  const nameTrimmed = draft.name.trim()
  const invalidName = nameTrimmed.length === 0
  const dirty =
    (nameTrimmed !== project.name && !invalidName) ||
    draft.visibility !== project.visibility ||
    draft.allowAutoFix !== project.allowAutoFix ||
    draft.autoApprove !== project.autoApprove

  const guard = useUnsavedGuard(dirty)

  const discard = () => setDraft(toDraft(project))

  const save = async () => {
    if (invalidName) return
    setSaving(true)
    const payload: UpdateProjectPayload = {}
    if (nameTrimmed !== project.name) payload.name = nameTrimmed
    if (draft.visibility !== project.visibility)
      payload.visibility = draft.visibility
    if (draft.allowAutoFix !== project.allowAutoFix)
      payload.allowAutoFix = draft.allowAutoFix
    if (draft.autoApprove !== project.autoApprove)
      payload.autoApprove = draft.autoApprove
    try {
      await projectService.update(project.id, payload)
      toast.success(t('projectDetail.settings.toastSaved'))
      await onChanged()
    } catch (err) {
      toast.error(
        apiErrorMessage(err, t('projectDetail.settings.toastSaveFail')),
      )
    } finally {
      setSaving(false)
    }
  }

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }))

  const featureLockedUpgrade = {
    code: 'FEATURE_LOCKED',
    metric: 'ai_fixes',
    limit: null,
    used: 0,
    requiredTier: 'PRO',
    upgradeUrl: '/pricing',
  } as const

  const onDelete = async () => {
    try {
      await projectService.remove(project.id)
      toast.success(t('projectDetail.settings.toastDeleted'))
      navigate('/')
    } catch (err) {
      toast.error(
        apiErrorMessage(err, t('projectDetail.settings.toastDeleteFail')),
      )
    }
  }

  return (
    <>
      {isOwner && (
        <SaveBar
          visible={dirty}
          saving={saving}
          shakeKey={guard.shakeKey}
          onSave={() => void save()}
          onDiscard={discard}
        />
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="gap-4 p-5">
          <div>
            <p className="text-sm font-medium">
              {t('projectDetail.settings.general')}
            </p>
            <p className="text-muted-foreground text-xs">
              {t('projectDetail.settings.generalDesc')}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="name">
                {t('projectDetail.settings.projectName')}
              </Label>
              <Input
                id="name"
                value={draft.name}
                onChange={(e) => set('name', e.target.value)}
                disabled={!isOwner}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="slug">{t('projectDetail.settings.slug')}</Label>
              <Input
                id="slug"
                value={project.slug}
                readOnly
                className="text-muted-foreground font-mono"
              />
            </div>
          </div>
        </Card>

        <Card className="gap-4 p-5">
          <div>
            <p className="text-sm font-medium">
              {t('projectDetail.settings.access')}
            </p>
            <p className="text-muted-foreground text-xs">
              {t('projectDetail.settings.accessDesc')}
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <VisibilityCard
              active={draft.visibility === 'PRIVATE'}
              disabled={!isOwner}
              icon={Lock}
              title={t('projectDetail.settings.privateTitle')}
              desc={t('projectDetail.settings.privateDesc')}
              onClick={() => isOwner && set('visibility', 'PRIVATE')}
            />
            <VisibilityCard
              active={draft.visibility === 'PUBLIC'}
              disabled={!isOwner}
              icon={Globe}
              title={t('projectDetail.settings.publicTitle')}
              desc={t('projectDetail.settings.publicDesc')}
              onClick={() => isOwner && set('visibility', 'PUBLIC')}
            />
          </div>
        </Card>

        <Card className="gap-4 p-5">
          <div>
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium">
                {t('projectDetail.settings.autoFix')}
              </p>
              {!canUseAiFix && (
                <Badge variant="secondary" className="gap-1">
                  <Crown className="size-3" />
                  {t('projectDetail.settings.autoFixUpgrade')}
                </Badge>
              )}
            </div>
            <p className="text-muted-foreground text-xs">
              {canUseAiFix
                ? t('projectDetail.settings.autoFixDesc')
                : t('projectDetail.settings.autoFixLockedDesc')}
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <VisibilityCard
              active={canUseAiFix && draft.allowAutoFix}
              disabled={!isOwner}
              icon={Zap}
              title={t('projectDetail.settings.autoFixOnTitle')}
              desc={t('projectDetail.settings.autoFixOnDesc')}
              onClick={() =>
                canUseAiFix
                  ? isOwner && set('allowAutoFix', true)
                  : showUpgrade(featureLockedUpgrade)
              }
            />
            <VisibilityCard
              active={!canUseAiFix || !draft.allowAutoFix}
              disabled={!isOwner}
              icon={ZapOff}
              title={t('projectDetail.settings.autoFixOffTitle')}
              desc={t('projectDetail.settings.autoFixOffDesc')}
              onClick={() =>
                canUseAiFix
                  ? isOwner && set('allowAutoFix', false)
                  : showUpgrade(featureLockedUpgrade)
              }
            />
          </div>
        </Card>

        <Card className="gap-4 p-5">
          <div>
            <p className="text-sm font-medium">
              {t('projectDetail.settings.autoApprove')}
            </p>
            <p className="text-muted-foreground text-xs">
              {t('projectDetail.settings.autoApproveDesc')}
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <VisibilityCard
              active={!draft.autoApprove}
              disabled={!isOwner}
              icon={ShieldCheck}
              title={t('projectDetail.settings.autoApproveOffTitle')}
              desc={t('projectDetail.settings.autoApproveOffDesc')}
              onClick={() => isOwner && set('autoApprove', false)}
            />
            <VisibilityCard
              active={draft.autoApprove}
              disabled={!isOwner}
              icon={Stamp}
              title={t('projectDetail.settings.autoApproveOnTitle')}
              desc={t('projectDetail.settings.autoApproveOnDesc')}
              onClick={() => isOwner && set('autoApprove', true)}
            />
          </div>
        </Card>

        <div className="lg:col-span-2">
          <MembersCard
            project={project}
            isOwner={isOwner}
            currentUserId={currentUserId}
            onChanged={onChanged}
          />
        </div>

        {isOwner && (
          <Card className="flex-row items-center justify-between gap-3 p-5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-lg">
                <SquareTerminal className="text-muted-foreground size-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {t('projectDetail.settings.mcpTitle')}
                </p>
                <p className="text-muted-foreground text-xs">
                  {t('projectDetail.settings.mcpDesc')}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={() => void navigate('/mcp')}>
              {t('projectDetail.settings.mcpManage')}
            </Button>
          </Card>
        )}

        {isOwner && (
          <Card className="border-destructive/30 gap-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-destructive text-sm font-medium">
                  {t('projectDetail.settings.dangerZone')}
                </p>
                <p className="text-muted-foreground text-xs">
                  {t('projectDetail.settings.dangerDesc')}
                </p>
              </div>
              <Button
                variant="destructive"
                onClick={() => setConfirmDelete(true)}>
                {t('projectDetail.settings.deleteProject')}
              </Button>
            </div>
            <ConfirmDialog
              open={confirmDelete}
              onOpenChange={setConfirmDelete}
              title={t('projectDetail.settings.deleteProject')}
              description={t('common.confirmDeleteDesc', {
                name: project.name,
              })}
              onConfirm={onDelete}
            />
          </Card>
        )}
      </div>
    </>
  )
}
