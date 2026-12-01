import { ConfirmDialog } from '@/components/confirm-dialog'
import { McpConnectTabs } from '@/components/mcp-connect-tabs'
import { McpGuide } from '@/components/mcp-guide'
import { PageTitle } from '@/components/page-title'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { useUpgrade } from '@/contexts/upgrade-context'
import { queryKeys } from '@/lib/query-keys'
import { apiErrorMessage, timeAgo } from '@/lib/utils'
import { apiKeyService, type ApiKey } from '@/services/apiKeyService'
import { projectService } from '@/services/projectService'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  Check,
  Copy,
  Database,
  DollarSign,
  KeyRound,
  Loader2,
  Plus,
  RotateCcw,
  SquareTerminal,
  Trash2,
  Zap,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

// Estimated data-processing cost — a display rate, not an actual bill.
const EST_COST_PER_GB = 0.1

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`
  return `${(n / 1024 ** 3).toFixed(2)} GB`
}

function SecretBox({ value }: { value: string }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  return (
    <div className="border-success/40 bg-success/5 flex flex-col gap-2 rounded-lg border p-3">
      <p className="text-success text-xs font-medium">{t('mcp.secretOnce')}</p>
      <div className="flex items-center gap-2">
        <code className="bg-background flex-1 truncate rounded border px-2 py-1.5 font-mono text-xs">
          {value}
        </code>
        <Button
          size="icon-sm"
          variant="outline"
          onClick={() => {
            void navigator.clipboard.writeText(value)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          }}>
          {copied ? <Check className="text-emerald-500" /> : <Copy />}
        </Button>
      </div>
    </div>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Activity
  label: string
  value: string
}) {
  return (
    <Card className="flex-row items-center gap-3 p-4">
      <div className="bg-muted flex size-9 items-center justify-center rounded-lg">
        <Icon className="text-muted-foreground size-4" />
      </div>
      <div>
        <p className="text-muted-foreground text-xs">{label}</p>
        <p className="text-lg font-semibold">{value}</p>
      </div>
    </Card>
  )
}

function scopeBadge(k: ApiKey, t: (s: string) => string) {
  if (k.isGateway)
    return (
      <Badge variant="secondary" className="gap-1">
        <Zap className="size-3" />
        {t('mcp.scope.gateway')}
      </Badge>
    )
  if (k.scope === 'PROJECT')
    return <Badge variant="outline">{t('mcp.scope.project')}</Badge>
  return <Badge variant="outline">{t('mcp.scope.device')}</Badge>
}

export default function McpPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { handleQuotaError } = useUpgrade()

  // Freshly revealed secret (gateway create/rotate or device/project key create) — shown exactly once and embedded into the command tab.
  const [revealed, setRevealed] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmRotate, setConfirmRotate] = useState(false)
  const [deviceLabel, setDeviceLabel] = useState('')
  const [advProject, setAdvProject] = useState('')

  const { data: gateway } = useQuery({
    queryKey: queryKeys.gatewayKey(),
    queryFn: () => apiKeyService.getGateway(),
  })
  const { data: keys = [] } = useQuery({
    queryKey: queryKeys.apiKeys(),
    queryFn: () => apiKeyService.list(),
  })
  const { data: projectsRes } = useQuery({
    queryKey: queryKeys.projects(),
    queryFn: () => projectService.list(),
  })
  const projects = projectsRes?.data ?? []

  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.apiKeys() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.gatewayKey() }),
    ])

  const totalCalls = keys.reduce((s, k) => s + k.toolCalls, 0)
  const totalBytes = keys.reduce((s, k) => s + k.bytesProcessed, 0)
  const estCost = (totalBytes / 1024 ** 3) * EST_COST_PER_GB

  const run = async (id: string, fn: () => Promise<void>) => {
    setBusy(id)
    try {
      await fn()
    } finally {
      setBusy(null)
    }
  }

  const generateGateway = () =>
    run('gateway', async () => {
      try {
        const res = await apiKeyService.ensureGateway()
        if (res.key) setRevealed(res.key)
        await invalidate()
      } catch (err) {
        toast.error(apiErrorMessage(err, t('mcp.toastFail')))
      }
    })

  const rotateGateway = () =>
    run('rotate', async () => {
      try {
        const res = await apiKeyService.rotateGateway()
        if (res.key) setRevealed(res.key)
        await invalidate()
        toast.success(t('mcp.toastRotated'))
      } catch (err) {
        toast.error(apiErrorMessage(err, t('mcp.toastFail')))
      }
    })

  const createDevice = () =>
    run('device', async () => {
      try {
        const created = await apiKeyService.create({
          scope: 'OWNER',
          label: deviceLabel.trim() || undefined,
        })
        setRevealed(created.key)
        setDeviceLabel('')
        await invalidate()
      } catch (err) {
        if (!handleQuotaError(err))
          toast.error(apiErrorMessage(err, t('mcp.toastFail')))
      }
    })

  const createProjectKey = () =>
    run('project', async () => {
      if (!advProject) return
      try {
        const created = await apiKeyService.create({
          scope: 'PROJECT',
          projectId: advProject,
          label: projects.find((p) => p.id === advProject)?.name ?? undefined,
        })
        setRevealed(created.key)
        setAdvProject('')
        await invalidate()
      } catch (err) {
        if (!handleQuotaError(err))
          toast.error(apiErrorMessage(err, t('mcp.toastFail')))
      }
    })

  const revoke = (id: string) =>
    run(id, async () => {
      try {
        await apiKeyService.revoke(id)
        toast.success(t('mcp.toastRevoked'))
        await invalidate()
      } catch (err) {
        toast.error(apiErrorMessage(err, t('mcp.toastFail')))
      }
    })

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 p-6 md:p-10">
      <PageTitle title={t('nav.mcp')} />
      <header className="flex items-center gap-2">
        <SquareTerminal className="size-5" />
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            {t('mcp.title')}
          </h1>
          <p className="text-muted-foreground text-sm">{t('mcp.subtitle')}</p>
        </div>
      </header>

      {/* Usage aggregated across all of the user's keys */}
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          icon={Activity}
          label={t('mcp.stat.calls')}
          value={totalCalls.toLocaleString()}
        />
        <StatCard
          icon={Database}
          label={t('mcp.stat.data')}
          value={formatBytes(totalBytes)}
        />
        <StatCard
          icon={DollarSign}
          label={t('mcp.stat.cost')}
          value={`$${estCost.toFixed(2)}`}
        />
      </div>

      {/* Connect: one gateway key covering every project the user has access to */}
      <Card className="gap-4 p-5">
        <div>
          <p className="text-sm font-medium">{t('mcp.connect.title')}</p>
          <p className="text-muted-foreground text-xs">
            {t('mcp.connect.desc')}
          </p>
        </div>

        {revealed && <SecretBox value={revealed} />}

        {!gateway && !revealed ? (
          <Button
            className="w-fit"
            disabled={busy === 'gateway'}
            onClick={() => void generateGateway()}>
            {busy === 'gateway' ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Zap />
            )}
            {t('mcp.connect.generate')}
          </Button>
        ) : (
          <>
            {/* Gateway reveal-once: the full key exists only right after create/rotate (revealed). On reload the key is hidden
                and connect tabs show the <KEY> placeholder; rotate to get a command with the key prefilled. */}
            <McpConnectTabs apiKey={revealed ?? undefined} />
            <div className="flex items-center justify-between gap-2">
              <p className="text-muted-foreground text-xs">
                {t(revealed ? 'mcp.connect.hasKey' : 'mcp.connect.masked')}
              </p>
              <Button
                variant="outline"
                size="sm"
                disabled={busy === 'rotate'}
                onClick={() => setConfirmRotate(true)}>
                {busy === 'rotate' ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <RotateCcw />
                )}
                {t('mcp.connect.rotate')}
              </Button>
            </div>
          </>
        )}
      </Card>

      {/* Your keys */}
      <Card className="gap-4 p-5">
        <div>
          <p className="text-sm font-medium">{t('mcp.keys.title')}</p>
          <p className="text-muted-foreground text-xs">{t('mcp.keys.desc')}</p>
        </div>
        {keys.length === 0 ? (
          <p className="text-muted-foreground text-xs">{t('mcp.keys.empty')}</p>
        ) : (
          <div className="flex flex-col">
            {keys.map((k, i) => (
              <div key={k.id}>
                {i > 0 && <Separator />}
                <div className="flex items-center gap-3 py-2.5">
                  <KeyRound className="text-muted-foreground size-4 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-medium">
                        {k.label ?? t('mcp.keys.noName')}
                      </p>
                      {scopeBadge(k, t)}
                    </div>
                    <p className="text-muted-foreground truncate font-mono text-xs">
                      {k.prefix}… ·{' '}
                      {k.lastUsedAt
                        ? t('mcp.keys.used', { time: timeAgo(k.lastUsedAt) })
                        : t('mcp.keys.neverUsed')}{' '}
                      · {t('mcp.keys.calls', { n: k.toolCalls })}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title={t('mcp.keys.revoke')}
                    disabled={busy === k.id}
                    onClick={() => void revoke(k.id)}>
                    {busy === k.id ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Trash2 />
                    )}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        <Separator />

        {/* Secondary device key (OWNER scope, labeled so individual machines can be revoked) */}
        <div className="flex items-end gap-2">
          <div className="grid flex-1 gap-1.5">
            <Label htmlFor="device-label">{t('mcp.keys.deviceLabel')}</Label>
            <Input
              id="device-label"
              value={deviceLabel}
              onChange={(e) => setDeviceLabel(e.target.value)}
              placeholder={t('mcp.keys.devicePlaceholder')}
            />
          </div>
          <Button
            variant="outline"
            disabled={busy === 'device'}
            onClick={() => void createDevice()}>
            {busy === 'device' ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Plus />
            )}
            {t('mcp.keys.addDevice')}
          </Button>
        </div>

        {/* Advanced: key scoped to a single project (replaces the old per-project card) */}
        <div className="flex items-end gap-2">
          <div className="grid flex-1 gap-1.5">
            <Label htmlFor="adv-project">{t('mcp.keys.advProject')}</Label>
            <select
              id="adv-project"
              value={advProject}
              onChange={(e) => setAdvProject(e.target.value)}
              className="border-input bg-background h-9 rounded-md border px-3 text-sm">
              <option value="">{t('mcp.keys.advPlaceholder')}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <Button
            variant="outline"
            disabled={!advProject || busy === 'project'}
            onClick={() => void createProjectKey()}>
            {busy === 'project' ? (
              <Loader2 className="animate-spin" />
            ) : (
              <KeyRound />
            )}
            {t('mcp.keys.addProject')}
          </Button>
        </div>
        <p className="text-muted-foreground text-xs">{t('mcp.keys.advHint')}</p>
      </Card>

      {/* Usage guide (prompts + tips) */}
      <McpGuide />

      <ConfirmDialog
        open={confirmRotate}
        onOpenChange={setConfirmRotate}
        title={t('mcp.connect.rotate')}
        description={t('mcp.connect.rotateConfirm')}
        onConfirm={rotateGateway}
      />
    </div>
  )
}
