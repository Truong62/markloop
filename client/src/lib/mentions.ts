// @mention: structured ref stored alongside text. start/length computed at send time to render the chip,
// won't drift because feedback/reply text isn't edited after sending.
export type MentionKind = 'user' | 'agent'

export interface Mention {
  type: MentionKind
  // user => userId; agent => apiKeyId.
  id: string
  label: string
  start: number
  length: number
}

// Mention selected by the user in the picker (offset unknown until send time).
export interface PickedMention {
  type: MentionKind
  id: string
  label: string
}

export interface MentionUser {
  id: string
  name: string
  avatar?: string | null
  sublabel?: string
}

export interface MentionAgent {
  id: string
  label: string
  online: boolean
}

const stripDiacritics = (s: string): string =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/đ/g, 'd')

// Diacritic- and case-insensitive matching (suits Vietnamese): typing "hung" matches "Hưng".
export const matchesQuery = (text: string, query: string): boolean =>
  stripDiacritics(text).includes(stripDiacritics(query))

// Locate each picked mention's "@label" token in the final text → offset.
// Mentions no longer present in the text (manually deleted by the user) are skipped — self-correcting.
export function buildMentions(
  text: string,
  picked: PickedMention[],
): Mention[] {
  const claimed: Array<[number, number]> = []
  const overlaps = (start: number, end: number): boolean =>
    claimed.some(([cs, ce]) => start < ce && cs < end)

  const out: Mention[] = []
  for (const m of picked) {
    const token = `@${m.label}`
    let idx = text.indexOf(token)
    while (idx !== -1 && overlaps(idx, idx + token.length)) {
      idx = text.indexOf(token, idx + 1)
    }
    if (idx === -1) continue
    claimed.push([idx, idx + token.length])
    out.push({
      type: m.type,
      id: m.id,
      label: m.label,
      start: idx,
      length: token.length,
    })
  }
  return out.sort((a, b) => a.start - b.start)
}

export interface MentionSegment {
  text: string
  mention?: Mention
}

// Split text into plain segments + mention segments for chip rendering.
export function segmentText(
  text: string,
  mentions: Mention[] | null | undefined,
): MentionSegment[] {
  if (!mentions?.length) return [{ text }]
  const sorted = [...mentions]
    .filter((m) => m.start >= 0 && m.start + m.length <= text.length)
    .sort((a, b) => a.start - b.start)

  const segments: MentionSegment[] = []
  let cursor = 0
  for (const m of sorted) {
    if (m.start < cursor) continue
    if (m.start > cursor) segments.push({ text: text.slice(cursor, m.start) })
    segments.push({ text: text.slice(m.start, m.start + m.length), mention: m })
    cursor = m.start + m.length
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor) })
  return segments
}
