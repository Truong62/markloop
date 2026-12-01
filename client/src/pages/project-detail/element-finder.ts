const VOID_TAGS = new Set([
  'img',
  'input',
  'br',
  'hr',
  'meta',
  'link',
  'source',
  'area',
  'base',
  'col',
  'embed',
  'param',
  'track',
  'wbr',
])

function pickIndexViaParser(
  html: string,
  selector: string,
  tag: string,
  id: string | undefined,
  classes: string[],
): number | null {
  if (typeof DOMParser === 'undefined') return null
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const el = doc.querySelector(selector)
    if (!el) return null
    const broad =
      tag + (id ? `#${id}` : '') + classes.map((c) => `.${c}`).join('')
    const cands = Array.from(doc.querySelectorAll(broad))
    const i = cands.indexOf(el)
    return i >= 0 ? i : null
  } catch {
    return null
  }
}

export function findElementRange(
  html: string,
  selector: string,
): [number, number] | null {
  const seg = selector.split('>').pop()?.trim()
  if (!seg) return null
  const tag = seg.match(/^([a-zA-Z][\w-]*)/)?.[1]?.toLowerCase()
  if (!tag) return null
  const id = seg.match(/#([\w-]+)/)?.[1]
  const classes = [...seg.matchAll(/\.([\w-]+)/g)].map((m) => m[1])
  const nth = seg.match(/:nth-of-type\((\d+)\)/)?.[1]

  const openRe = new RegExp(`<${tag}(\\s[^>]*)?>`, 'gi')
  const starts: number[] = []
  for (let m = openRe.exec(html); m; m = openRe.exec(html)) {
    const attrs = m[1] ?? ''
    if (id && !new RegExp(`\\bid\\s*=\\s*["']${id}["']`).test(attrs)) continue
    if (classes.length) {
      const cls = (
        attrs.match(/\bclass\s*=\s*["']([^"']*)["']/)?.[1] ?? ''
      ).split(/\s+/)
      if (!classes.every((c) => cls.includes(c))) continue
    }
    starts.push(m.index)
  }
  if (!starts.length) return null

  let pick = pickIndexViaParser(html, selector, tag, id, classes)
  if (pick == null || pick >= starts.length) pick = nth ? Number(nth) - 1 : 0
  const start = starts[pick] ?? starts[0]
  const openEnd = html.indexOf('>', start) + 1
  if (html.slice(start, openEnd).endsWith('/>') || VOID_TAGS.has(tag)) {
    return [start, openEnd]
  }

  const scanRe = new RegExp(`<${tag}(\\s[^>]*)?>|</${tag}\\s*>`, 'gi')
  scanRe.lastIndex = start
  let depth = 0
  for (let r = scanRe.exec(html); r; r = scanRe.exec(html)) {
    if (r[0].startsWith('</')) {
      if (--depth === 0) return [start, scanRe.lastIndex]
    } else if (!r[0].endsWith('/>')) {
      depth++
    }
  }
  return [start, openEnd]
}
