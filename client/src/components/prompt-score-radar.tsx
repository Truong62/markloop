import type { PromptScore } from '@/services/promptService'
import { Info } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const AXES: { key: keyof PromptScore; labelKey: string }[] = [
  { key: 'clarity', labelKey: 'projectDetail.prompt.axes.clarity' },
  { key: 'target', labelKey: 'projectDetail.prompt.axes.target' },
  { key: 'evidence', labelKey: 'projectDetail.prompt.axes.evidence' },
  { key: 'scope', labelKey: 'projectDetail.prompt.axes.scope' },
  { key: 'action', labelKey: 'projectDetail.prompt.axes.action' },
]
const HAND = "'Patrick Hand', cursive"

const TIER_COLORS: Record<'good' | 'ok' | 'bad', { c: string; bg: string }> = {
  good: { c: '#3E8E5A', bg: '#2E7D4E' },
  ok: { c: '#D98E32', bg: '#C0680F' },
  bad: { c: '#E2483D', bg: '#D63A2E' },
}

function mulberry32(a: number) {
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function roughLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rng: () => number,
  segs: number,
  amp: number,
) {
  const dx = x2 - x1,
    dy = y2 - y1,
    len = Math.hypot(dx, dy) || 1,
    px = -dy / len,
    py = dx / len
  let d = `M ${x1.toFixed(1)} ${y1.toFixed(1)}`
  for (let i = 1; i <= segs; i++) {
    const t = i / segs,
      j = i === segs ? 0 : (rng() * 2 - 1) * amp
    d += ` L ${(x1 + dx * t + px * j).toFixed(1)} ${(y1 + dy * t + py * j).toFixed(1)}`
  }
  return d
}
function roughPoly(
  pts: number[][],
  rng: () => number,
  segs: number,
  amp: number,
) {
  let d = ''
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length]
    const seg = roughLine(a[0], a[1], b[0], b[1], rng, segs, amp)
    d += i === 0 ? seg : ' ' + seg.replace(/^M[^L]*/, '')
  }
  return d + ' Z'
}
function blobPts(
  cx: number,
  cy: number,
  r: number,
  n: number,
  jit: number,
  rng: () => number,
) {
  const p: number[][] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI,
      rr = r * (1 + (rng() * 2 - 1) * jit)
    p.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr])
  }
  return p
}
function blobPath(pts: number[][]) {
  const n = pts.length,
    mid = (p: number[], q: number[]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
  let d = `M ${mid(pts[n - 1], pts[0])
    .map((v) => v.toFixed(1))
    .join(' ')}`
  for (let i = 0; i < n; i++) {
    const c = pts[i],
      m = mid(c, pts[(i + 1) % n])
    d += ` Q ${c[0].toFixed(1)} ${c[1].toFixed(1)} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`
  }
  return d + ' Z'
}

function WaxSeal({
  score,
  bg,
  label,
}: {
  score: number
  bg: string
  label: string
}) {
  const { t } = useTranslation()
  const S = 164,
    c = S / 2,
    Rr = 64,
    rng = mulberry32(11)
  const outer = blobPts(c, c, Rr, 12, 0.085, rng)
  const inner = outer.map(([x, y]) => [c + (x - c) * 0.82, c + (y - c) * 0.82])
  return (
    <svg
      width={S}
      height={S}
      viewBox={`0 0 ${S} ${S}`}
      style={{ overflow: 'visible' }}>
      <defs>
        <filter id="seal-sh" x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow
            dx="2"
            dy="4"
            stdDeviation="3.4"
            floodColor="#000"
            floodOpacity="0.24"
          />
        </filter>
        <radialGradient id="seal-gr" cx="38%" cy="30%" r="78%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.20" />
          <stop offset="60%" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d={blobPath(outer)} fill={bg} filter="url(#seal-sh)" />
      <path d={blobPath(outer)} fill="url(#seal-gr)" />
      <path
        d={blobPath(inner)}
        fill="none"
        stroke="#FFF3D6"
        strokeOpacity={0.5}
        strokeWidth={1.6}
      />
      <text
        x={c}
        y={c - 23}
        textAnchor="middle"
        style={{
          fontFamily: HAND,
          fontSize: 12.5,
          letterSpacing: '.05em',
          fill: '#FFF3D6',
        }}>
        {t('projectDetail.prompt.scoreSeal')}
      </text>
      <text
        x={c}
        y={c + 14}
        textAnchor="middle"
        style={{
          fontFamily: HAND,
          fontSize: 52,
          fill: '#FFD550',
          filter: 'drop-shadow(0 2px 0 rgba(0,0,0,.28))',
        }}>
        {score}
      </text>
      <text
        x={c}
        y={c + 37}
        textAnchor="middle"
        style={{
          fontFamily: HAND,
          fontSize: 15,
          letterSpacing: '.04em',
          fill: '#FFF3D6',
        }}>
        {label}
      </text>
    </svg>
  )
}

export function PromptScoreRadar({
  score,
  weakest,
  hint,
  tier,
}: {
  score: PromptScore
  weakest?: keyof PromptScore | null
  hint?: string
  tier: { label: string; level: 'good' | 'ok' | 'bad' }
}) {
  const { t } = useTranslation()
  const colors = TIER_COLORS[tier.level]

  const N = AXES.length,
    size = 340,
    cx = size / 2,
    cy = size / 2,
    R = 118,
    AMP = 2.8
  const ang = (i: number) => ((-90 + (i * 360) / N) * Math.PI) / 180
  const pt = (i: number, r: number) => [
    cx + Math.cos(ang(i)) * r,
    cy + Math.sin(ang(i)) * r,
  ]
  const rng = mulberry32(7)
  const ringPts = (r: number) => AXES.map((_, i) => pt(i, r))
  const dataPts = AXES.map((ax, i) => pt(i, (R * score[ax.key]) / 100))

  return (
    <div className="bg-card ring-border rounded-2xl border p-4 shadow-sm ring-1">
      <div className="relative">
        <div className="absolute -top-2 -right-2 z-10">
          <WaxSeal score={score.overall} bg={colors.bg} label={tier.label} />
        </div>

        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          style={{ overflow: 'visible' }}
          className="mx-auto block h-auto w-full max-w-[340px]">
          {[25, 50, 75, 100].map((rv) => {
            const outer = rv === 100
            return (
              <path
                key={rv}
                d={roughPoly(ringPts((R * rv) / 100), rng, 3, AMP)}
                fill="none"
                className="stroke-foreground"
                strokeOpacity={outer ? 0.34 : 0.16}
                strokeWidth={outer ? 1.5 : 1.2}
                strokeDasharray={outer ? '8 5' : '6 4'}
                strokeLinejoin="round"
              />
            )
          })}

          {AXES.map((_, i) => {
            const [x, y] = pt(i, R)
            return (
              <path
                key={i}
                d={roughLine(cx, cy, x, y, rng, 3, AMP * 0.8)}
                fill="none"
                className="stroke-foreground"
                strokeOpacity={0.2}
                strokeWidth={1}
                strokeLinecap="round"
              />
            )
          })}

          <path
            d={roughPoly(dataPts, rng, 4, AMP)}
            fill="#F4C84B"
            fillOpacity={0.3}
            className="stroke-foreground"
            strokeWidth={3}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {dataPts.map(([x, y], i) => (
            <circle
              key={i}
              cx={x.toFixed(1)}
              cy={y.toFixed(1)}
              r="4.5"
              className="fill-foreground stroke-background"
              strokeWidth="2"
            />
          ))}

          {[25, 50, 75].map((val) => (
            <text
              key={val}
              x={cx + 6}
              y={cy - (R * val) / 100 + 3}
              className="fill-muted-foreground"
              style={{ fontFamily: HAND, fontSize: 11 }}>
              {val}
            </text>
          ))}

          {AXES.map((ax, i) => {
            const [x, y] = pt(i, R + 26)
            return (
              <text
                key={ax.key}
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-foreground"
                style={{ fontFamily: HAND, fontSize: 15 }}>
                {t(ax.labelKey)} {score[ax.key]}
              </text>
            )
          })}
        </svg>
      </div>

      <div className="mt-2 flex items-end justify-center gap-1.5">
        <span
          style={{ fontFamily: HAND, color: colors.c }}
          className="text-5xl leading-none font-bold">
          {score.overall}
        </span>
        <span className="text-muted-foreground mb-1 text-sm font-medium">
          /100
        </span>
        <span
          style={{ fontFamily: HAND, color: colors.c }}
          className="mb-0.5 text-lg font-bold">
          {tier.label}
        </span>
      </div>

      {hint && (
        <p className="text-muted-foreground mt-2 flex items-center justify-center gap-1.5 text-center text-xs">
          {hint}
          {weakest && <Info className="size-3.5 shrink-0" />}
        </p>
      )}
    </div>
  )
}
