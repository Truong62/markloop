import { API_BASE_URL } from '@/axios'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

const MCP_URL = `${API_BASE_URL}/mcp`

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

export function McpConnectTabs({
  apiKey,
  serverName,
}: {
  apiKey?: string
  serverName?: string
}) {
  const { t } = useTranslation()
  const k = apiKey ?? '<KEY>'

  // Server name must be unique across keys (claude mcp add errors "already exists" on a clash).
  // Prefer serverName (e.g. project slug); otherwise append a suffix derived from the key.
  const name =
    serverName ??
    (apiKey ? `markloop-${apiKey.replace(/^sk_/, '').slice(0, 6)}` : 'markloop')

  const mcpJson = `{
  "mcpServers": {
    "${name}": {
      "url": "${MCP_URL}",
      "headers": { "Authorization": "Bearer ${k}" }
    }
  }
}`

  const tools: {
    value: string
    label: string
    hint: string
    snippet: string
    pre?: boolean
  }[] = [
    {
      value: 'claude-code',
      label: 'Claude Code',
      hint: t('projects.dialog.ai.cliHint'),
      snippet: `claude mcp add --transport http markloop ${MCP_URL} --header "Authorization: Bearer ${k}"`,
    },
    {
      value: 'cursor',
      label: 'Cursor',
      hint: t('projects.dialog.ai.configHint', { path: '~/.cursor/mcp.json' }),
      snippet: mcpJson,
      pre: true,
    },
    {
      value: 'codex',
      label: 'Codex',
      hint: t('projects.dialog.ai.configHint', {
        path: '~/.codex/config.toml',
      }),
      snippet: `[mcp_servers.${name}]
url = "${MCP_URL}"
http_headers = { "Authorization" = "Bearer ${k}" }`,
      pre: true,
    },
    {
      value: 'gemini',
      label: 'Gemini CLI',
      hint: t('projects.dialog.ai.configHint', {
        path: '~/.gemini/settings.json',
      }),
      snippet: `{
  "mcpServers": {
    "${name}": {
      "httpUrl": "${MCP_URL}",
      "headers": { "Authorization": "Bearer ${k}" }
    }
  }
}`,
      pre: true,
    },
    {
      value: 'antigravity',
      label: 'Antigravity',
      hint: t('projects.dialog.ai.configHint', {
        path: '~/.antigravity/mcp.json',
      }),
      snippet: mcpJson,
      pre: true,
    },
    {
      value: 'desktop',
      label: 'Claude Desktop',
      hint: t('projects.dialog.ai.desktopHint'),
      snippet: `{
  "mcpServers": {
    "${name}": {
      "type": "http",
      "url": "${MCP_URL}",
      "headers": { "Authorization": "Bearer ${k}" }
    }
  }
}`,
      pre: true,
    },
  ]

  return (
    <Tabs defaultValue="claude-code">
      <TabsList className="max-w-full overflow-x-auto">
        {tools.map((tool) => (
          <TabsTrigger key={tool.value} value={tool.value}>
            {tool.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {tools.map((tool) => (
        <TabsContent key={tool.value} value={tool.value} className="mt-2">
          <p className="text-muted-foreground mb-1.5 flex min-h-8 items-end text-[11px]">
            {tool.hint}
          </p>
          <div className="bg-background flex h-40 items-start gap-2 overflow-auto rounded-md border px-2.5 py-2">
            {tool.pre ? (
              <pre className="text-muted-foreground flex-1 overflow-x-auto font-mono text-[11px] leading-relaxed">
                {tool.snippet}
              </pre>
            ) : (
              <code className="text-muted-foreground flex-1 font-mono text-[11px] leading-relaxed break-all">
                {tool.snippet}
              </code>
            )}
            <CopyButton value={tool.snippet} />
          </div>
        </TabsContent>
      ))}
    </Tabs>
  )
}
