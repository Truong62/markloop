import { Card } from '@/components/ui/card'
import { Check, Copy, Lightbulb, Terminal } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(value)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <button
      onClick={() => void copy()}
      title="Copy"
      className="text-muted-foreground hover:text-foreground shrink-0 cursor-pointer transition-colors">
      {copied ? (
        <Check className="size-3.5 text-emerald-500" />
      ) : (
        <Copy className="size-3.5" />
      )}
    </button>
  )
}

export function McpGuide() {
  const { t } = useTranslation()
  const prompts = [1, 2, 3, 4, 5, 6].map((i) => ({
    title: t(`settings.mcp.p${i}t`),
    desc: t(`settings.mcp.p${i}d`),
    text: t(`settings.mcp.p${i}x`),
  }))
  const tips = [1, 2, 3, 4].map((i) => ({
    title: t(`settings.mcp.tip${i}t`),
    desc: t(`settings.mcp.tip${i}d`),
  }))

  return (
    <Card className="gap-5 p-5">
      <div className="flex items-center gap-2">
        <Terminal className="text-muted-foreground size-4" />
        <span className="text-muted-foreground font-mono text-xs tracking-wide uppercase">
          MCP Guide
        </span>
      </div>
      <div>
        <h2 className="font-heading text-lg font-semibold tracking-tight">
          {t('settings.mcp.title')}
        </h2>
        <p className="text-muted-foreground mt-1 text-sm">
          {t('settings.mcp.intro')}
        </p>
      </div>

      <div>
        <p className="mb-2.5 text-sm font-medium">{t('settings.mcp.ask')}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {prompts.map((p) => (
            <div
              key={p.title}
              className="ring-foreground/10 rounded-xl p-3.5 ring-1">
              <p className="text-sm font-medium">{p.title}</p>
              <p className="text-muted-foreground mt-0.5 text-xs">{p.desc}</p>
              <div className="bg-muted/50 mt-2.5 flex items-start gap-2 rounded-md px-2.5 py-2">
                <code className="text-muted-foreground flex-1 font-mono text-[11px] leading-relaxed">
                  “{p.text}”
                </code>
                <CopyButton value={p.text} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2.5 flex items-center gap-1.5 text-sm font-medium">
          <Lightbulb className="size-4" />
          {t('settings.mcp.tips')}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {tips.map((tip) => (
            <div
              key={tip.title}
              className="ring-foreground/10 rounded-xl p-3.5 ring-1">
              <p className="text-sm font-medium">{tip.title}</p>
              <p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">
                {tip.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </Card>
  )
}
