import { Textarea } from '@/components/ui/textarea'
import { UserAvatar } from '@/components/user-avatar'
import {
  matchesQuery,
  type MentionAgent,
  type MentionUser,
  type PickedMention,
} from '@/lib/mentions'
import { cn } from '@/lib/utils'
import { Bot, Plus } from 'lucide-react'
import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react'
import { useTranslation } from 'react-i18next'

type Option =
  | { kind: 'user'; user: MentionUser }
  | { kind: 'agent'; agent: MentionAgent }
  | { kind: 'connect' }

interface MentionQuery {
  at: number
  text: string
}

export function MentionTextarea({
  value,
  onChange,
  mentions,
  onMentionsChange,
  users,
  agents,
  canTagAgent,
  onConnectAgent,
  onSubmitShortcut,
  onTyping,
  placeholder,
  className,
  autoFocus,
  rows,
  disabled,
  onPaste,
  placement = 'bottom',
}: {
  value: string
  onChange: (value: string) => void
  mentions: PickedMention[]
  onMentionsChange: (mentions: PickedMention[]) => void
  users: MentionUser[]
  agents: MentionAgent[]
  canTagAgent: boolean
  onConnectAgent?: () => void
  onSubmitShortcut?: () => void
  onTyping?: (typing: boolean) => void
  placeholder?: string
  className?: string
  autoFocus?: boolean
  rows?: number
  disabled?: boolean
  onPaste?: (e: ClipboardEvent<HTMLTextAreaElement>) => void
  placement?: 'top' | 'bottom'
}) {
  const { t } = useTranslation()
  const ref = useRef<HTMLTextAreaElement>(null)
  const [query, setQuery] = useState<MentionQuery | null>(null)
  const [active, setActive] = useState(0)

  // Emit onTyping only on false↔true transitions (not per keystroke), with a 3s idle
  // timeout that sends false — each keystroke used to fire a socket event.
  const onTypingRef = useRef(onTyping)
  useEffect(() => {
    onTypingRef.current = onTyping
  })
  const typingSentRef = useRef(false)
  const idleTimerRef = useRef<number | null>(null)
  const notifyTyping = (typing: boolean) => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current)
      idleTimerRef.current = null
    }
    if (typing) {
      if (!typingSentRef.current) {
        typingSentRef.current = true
        onTypingRef.current?.(true)
      }
      idleTimerRef.current = window.setTimeout(() => {
        idleTimerRef.current = null
        typingSentRef.current = false
        onTypingRef.current?.(false)
      }, 3000)
    } else if (typingSentRef.current) {
      typingSentRef.current = false
      onTypingRef.current?.(false)
    }
  }
  const notifyTypingRef = useRef(notifyTyping)
  useEffect(() => {
    notifyTypingRef.current = notifyTyping
  })
  // The value can be cleared programmatically (e.g. after sending a reply) without an
  // onChange — sync the typing state so the next keystroke re-emits true.
  useEffect(() => {
    if (!value.trim()) notifyTypingRef.current(false)
  }, [value])
  useEffect(
    () => () => {
      if (idleTimerRef.current !== null)
        window.clearTimeout(idleTimerRef.current)
      if (typingSentRef.current) {
        typingSentRef.current = false
        onTypingRef.current?.(false)
      }
    },
    [],
  )

  // Scan backwards from the caret for "@..." (single token, stops at whitespace).
  const syncQuery = (val: string, caret: number) => {
    let i = caret - 1
    while (i >= 0 && !/\s/.test(val[i]) && val[i] !== '@') i--
    if (i < 0 || val[i] !== '@') return setQuery(null)
    if (i > 0 && !/\s/.test(val[i - 1])) return setQuery(null)
    setQuery({ at: i, text: val.slice(i + 1, caret) })
    setActive(0)
  }

  const q = query?.text ?? ''
  const userOpts = users
    .filter((u) => !q || matchesQuery(u.name, q))
    .slice(0, 6)
  const agentOpts = canTagAgent
    ? agents.filter((a) => !q || matchesQuery(a.label, q)).slice(0, 6)
    : []

  const options: Option[] = [
    ...userOpts.map((user) => ({ kind: 'user', user }) as const),
    ...agentOpts.map((agent) => ({ kind: 'agent', agent }) as const),
    ...(canTagAgent && agents.length === 0 && onConnectAgent
      ? [{ kind: 'connect' } as const]
      : []),
  ]
  const open = !!query && options.length > 0

  // Tagged an offline agent → warn that processing is delayed (waiting for the agent to come online) so it isn't mistaken for a hang.
  const offlineTagged = mentions.some(
    (m) => m.type === 'agent' && agents.some((a) => a.id === m.id && !a.online),
  )

  const insert = (type: 'user' | 'agent', id: string, label: string) => {
    if (!query) return
    const caret = query.at + 1 + query.text.length
    const token = `@${label}`
    const next = value.slice(0, query.at) + token + ' ' + value.slice(caret)
    onChange(next)
    onMentionsChange([
      ...mentions.filter((m) => !(m.type === type && m.id === id)),
      { type, id, label },
    ])
    setQuery(null)
    const pos = query.at + token.length + 1
    requestAnimationFrame(() => {
      ref.current?.focus()
      ref.current?.setSelectionRange(pos, pos)
    })
  }

  const choose = (opt: Option) => {
    if (opt.kind === 'user') insert('user', opt.user.id, opt.user.name)
    else if (opt.kind === 'agent')
      insert('agent', opt.agent.id, opt.agent.label)
    else {
      setQuery(null)
      onConnectAgent?.()
    }
  }

  const handleChange = (val: string, caret: number) => {
    onChange(val)
    notifyTyping(val.trim().length > 0)
    syncQuery(val, caret)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (open) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        return setActive((i) => (i + 1) % options.length)
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        return setActive((i) => (i - 1 + options.length) % options.length)
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        return choose(options[active])
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        return setQuery(null)
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      onSubmitShortcut?.()
    }
  }

  return (
    <div className="relative flex-1">
      {open && (
        <div
          className={cn(
            'bg-popover text-popover-foreground absolute left-0 z-50 max-h-56 w-full min-w-56 overflow-y-auto rounded-lg border p-1 shadow-md',
            placement === 'top' ? 'bottom-full mb-1' : 'top-full mt-1',
          )}>
          {options.map((opt, i) => {
            const isActive = i === active
            const base = cn(
              'flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm',
              isActive && 'bg-accent',
            )
            if (opt.kind === 'user')
              return (
                <button
                  type="button"
                  key={`u-${opt.user.id}`}
                  className={base}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    choose(opt)
                  }}>
                  <UserAvatar
                    name={opt.user.name}
                    src={opt.user.avatar}
                    className="size-6 shrink-0"
                  />
                  <span className="min-w-0 flex-1 truncate text-left">
                    {opt.user.name}
                    {opt.user.sublabel && (
                      <span className="text-muted-foreground ml-1 text-xs">
                        {opt.user.sublabel}
                      </span>
                    )}
                  </span>
                </button>
              )
            if (opt.kind === 'agent')
              return (
                <button
                  type="button"
                  key={`a-${opt.agent.id}`}
                  className={base}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    choose(opt)
                  }}>
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-violet-500/15">
                    <Bot className="size-3.5 text-violet-600 dark:text-violet-400" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-left">
                    {opt.agent.label}
                  </span>
                  <span
                    className={cn(
                      'flex items-center gap-1 text-[11px]',
                      opt.agent.online
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-muted-foreground',
                    )}>
                    <span
                      className={cn(
                        'size-1.5 rounded-full',
                        opt.agent.online
                          ? 'bg-emerald-500'
                          : 'bg-muted-foreground/50',
                      )}
                    />
                    {t(
                      opt.agent.online
                        ? 'mention.agentOnline'
                        : 'mention.agentOffline',
                    )}
                  </span>
                </button>
              )
            return (
              <button
                type="button"
                key="connect"
                className={base}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => {
                  e.preventDefault()
                  choose(opt)
                }}>
                <span className="bg-muted flex size-6 shrink-0 items-center justify-center rounded-full">
                  <Plus className="size-3.5" />
                </span>
                <span className="flex-1 text-left">
                  {t('mention.connectAgent')}
                </span>
              </button>
            )
          })}
        </div>
      )}
      <Textarea
        ref={ref}
        value={value}
        disabled={disabled}
        autoFocus={autoFocus}
        rows={rows}
        placeholder={placeholder}
        className={className}
        onChange={(e) =>
          handleChange(e.target.value, e.target.selectionStart ?? 0)
        }
        onKeyUp={(e) => {
          // caret moved via arrow keys/click while the popover is closed → update the query.
          if (!open)
            syncQuery(
              e.currentTarget.value,
              e.currentTarget.selectionStart ?? 0,
            )
        }}
        onClick={(e) =>
          syncQuery(e.currentTarget.value, e.currentTarget.selectionStart ?? 0)
        }
        onBlur={() => setQuery(null)}
        onKeyDown={handleKeyDown}
        onPaste={onPaste}
      />
      {offlineTagged && (
        <p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-1 text-[11px]">
          <span className="bg-muted-foreground/50 size-1.5 rounded-full" />
          {t('mention.agentOfflineHint')}
          {onConnectAgent && (
            <button
              type="button"
              onClick={onConnectAgent}
              className="text-primary underline-offset-2 hover:underline">
              {t('mention.agentOfflineHelp')}
            </button>
          )}
        </p>
      )}
    </div>
  )
}
