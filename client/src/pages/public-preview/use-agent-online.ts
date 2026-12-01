import { useEffect, useState } from 'react'

const AGENT_ONLINE_WINDOW_MS = 2 * 60_000

// The agent is stateless over MCP (poll-based), so "online" = a recent MCP call (mcpSeenAt / agent:seen).
export function useAgentOnline(agentSeenAt: string | null): boolean {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])
  if (!agentSeenAt) return false
  return now - Date.parse(agentSeenAt) < AGENT_ONLINE_WINDOW_MS
}
