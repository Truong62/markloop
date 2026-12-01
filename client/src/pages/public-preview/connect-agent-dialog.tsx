import { McpConnectTabs } from '@/components/mcp-connect-tabs'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { queryKeys } from '@/lib/query-keys'
import { apiErrorMessage } from '@/lib/utils'
import { apiKeyService } from '@/services/apiKeyService'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronDown, Copy, Loader2, RotateCcw, Zap } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

// Two modes, both serverless. Watch: run once, leave open → tags (including replies) auto-apply.
// One-off: run then exit. Both only touch pins tagged @agent (QUEUED/opt-in), not every feedback.
function watchCommand(projectName: string): string {
  return `claude "Watch Markloop feedback for the '${projectName}' project and apply each pin tagged for the agent as it arrives — keep watching"`
}
function pinCommand(pinId: string): string {
  return `claude "Apply Markloop feedback pin ${pinId}"`
}
function projectCommand(projectName: string): string {
  return `claude "Apply Markloop feedback tagged for the agent in the '${projectName}' project"`
}

function CommandLine({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="bg-background flex min-w-0 items-start gap-2 rounded-md border px-2.5 py-2">
      <code className="text-muted-foreground min-w-0 flex-1 font-mono text-[11px] leading-relaxed break-all whitespace-pre-wrap">
        {value}
      </code>
      <button
        type="button"
        title="Copy"
        onClick={() => {
          void navigator.clipboard.writeText(value)
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        }}
        className="text-muted-foreground hover:text-foreground shrink-0 cursor-pointer transition-colors">
        {copied ? (
          <Check className="size-3.5 text-emerald-500" />
        ) : (
          <Copy className="size-3.5" />
        )}
      </button>
    </div>
  )
}

// Registering MCP (claude mcp add) is a one-time step; the agent is only ONLINE while a SESSION runs the
// watch_feedback loop (calling the MCP tool → updates mcpSeenAt). The dialog clearly separates these two steps.
export function ConnectAgentDialog({
  open,
  onOpenChange,
  projectName,
  pinId,
  neverConnected,
  onRecheck,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectName: string
  pinId?: string | null
  neverConnected: boolean
  onRecheck: () => void | Promise<void>
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [revealed, setRevealed] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)
  const [rechecking, setRechecking] = useState(false)
  const [showRegister, setShowRegister] = useState(neverConnected)

  const { data: gateway, isLoading } = useQuery({
    queryKey: queryKeys.gatewayKey(),
    queryFn: () => apiKeyService.getGateway(),
    enabled: open,
  })
  // The full secret is only available right after generation (`revealed`). When a gateway
  // already exists but wasn't generated this session, McpConnectTabs renders the <KEY> placeholder.
  const apiKey = revealed ?? undefined

  const generateKey = async () => {
    setGenerating(true)
    try {
      const res = await apiKeyService.ensureGateway()
      if (res.key) setRevealed(res.key)
      await queryClient.invalidateQueries({ queryKey: queryKeys.gatewayKey() })
    } catch (err) {
      toast.error(apiErrorMessage(err, t('mcp.toastFail')))
    } finally {
      setGenerating(false)
    }
  }

  const handleRecheck = async () => {
    setRechecking(true)
    try {
      await onRecheck()
    } finally {
      setRechecking(false)
    }
    onOpenChange(false)
  }

  const registerBlock = isLoading ? (
    <div className="text-muted-foreground flex items-center gap-2 py-4 text-sm">
      <Loader2 className="size-4 animate-spin" />
      {t('common.loading')}
    </div>
  ) : !gateway && !revealed ? (
    <Button
      className="w-fit"
      disabled={generating}
      onClick={() => void generateKey()}>
      {generating ? <Loader2 className="animate-spin" /> : <Zap />}
      {t('mcp.connect.generate')}
    </Button>
  ) : (
    <div className="min-w-0 space-y-1.5">
      <p className="text-muted-foreground text-xs">
        {t('publicPreview.connectAgent.alreadyRegistered')}
      </p>
      <McpConnectTabs apiKey={apiKey} />
    </div>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('publicPreview.connectAgent.title')}</DialogTitle>
          <DialogDescription>
            {t(
              neverConnected
                ? 'publicPreview.connectAgent.descFirst'
                : 'publicPreview.connectAgent.descAgain',
            )}
          </DialogDescription>
        </DialogHeader>

        {/* Registration step: shown by default for newcomers; collapsed for those already registered. */}
        {neverConnected || showRegister ? (
          <div className="min-w-0 space-y-1.5">
            <p className="text-foreground text-sm font-medium">
              {t('publicPreview.connectAgent.registerTitle')}
            </p>
            {registerBlock}
          </div>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            className="w-fit"
            onClick={() => setShowRegister(true)}>
            <ChevronDown />
            {t('publicPreview.connectAgent.showRegister')}
          </Button>
        )}

        {/* Agent run step (on-demand): run one command, apply, then exit. */}
        <div className="min-w-0 space-y-3">
          <p className="text-foreground text-sm font-medium">
            {t('publicPreview.connectAgent.sessionTitle')}
          </p>

          <div className="min-w-0 space-y-1.5">
            <p className="text-muted-foreground text-xs">
              {t('publicPreview.connectAgent.sessionWatch')}
            </p>
            <CommandLine value={watchCommand(projectName)} />
          </div>

          <div className="min-w-0 space-y-1.5">
            <p className="text-muted-foreground text-xs">
              {t(
                pinId
                  ? 'publicPreview.connectAgent.sessionOncePin'
                  : 'publicPreview.connectAgent.sessionOnceAll',
              )}
            </p>
            <CommandLine
              value={pinId ? pinCommand(pinId) : projectCommand(projectName)}
            />
          </div>

          <p className="text-muted-foreground text-xs">
            {t('publicPreview.connectAgent.sessionOther')}
          </p>
          <p className="text-muted-foreground text-xs">
            {t('publicPreview.connectAgent.sessionScope')}
          </p>
        </div>

        <div className="flex justify-end">
          <Button disabled={rechecking} onClick={() => void handleRecheck()}>
            {rechecking ? <Loader2 className="animate-spin" /> : <RotateCcw />}
            {t('publicPreview.aiRecheck')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
