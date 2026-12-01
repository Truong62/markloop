import { McpConnectTabs } from '@/components/mcp-connect-tabs'
import { Button } from '@/components/ui/button'
import { apiErrorMessage } from '@/lib/utils'
import { apiKeyService } from '@/services/apiKeyService'
import { Check, Copy, KeyRound, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  return (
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
  )
}

export function AiPublishGuide() {
  const { t } = useTranslation()
  const [key, setKey] = useState<string | null>(null)
  const [minting, setMinting] = useState(false)

  const mintKey = async () => {
    setMinting(true)
    try {
      const created = await apiKeyService.create({
        scope: 'OWNER',
        label: 'AI publish onboarding',
      })
      setKey(created.key)
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.dialog.ai.keyFail')))
    } finally {
      setMinting(false)
    }
  }

  return (
    <div className="bg-muted/40 flex flex-col gap-3 rounded-lg border p-3.5">
      <p className="text-muted-foreground text-xs leading-relaxed">
        {t('projects.dialog.ai.intro')}
      </p>

      {key ? (
        <div className="bg-background flex items-center gap-2 rounded-md border px-2.5 py-2">
          <KeyRound className="text-muted-foreground size-3.5 shrink-0" />
          <code className="flex-1 truncate font-mono text-[11px]">{key}</code>
          <CopyButton value={key} />
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit"
          onClick={() => void mintKey()}
          disabled={minting}>
          {minting ? <Loader2 className="animate-spin" /> : <KeyRound />}
          {t('projects.dialog.ai.mintKey')}
        </Button>
      )}

      <McpConnectTabs apiKey={key ?? undefined} />

      <p className="text-muted-foreground text-[11px] leading-relaxed">
        {t('projects.dialog.ai.publishHint')}
      </p>
    </div>
  )
}
