import { cn } from '@/lib/utils'

// Small, self-drawn line illustrations for empty states. One consistent language:
// neutral strokes via currentColor (inherits the muted EmptyState color) plus a
// single `text-primary` accent element per drawing. Sized ~140px, override via className.

const SVG = 'h-auto w-36'

export function FeedbackIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 160 120"
      fill="none"
      className={cn(SVG, className)}
      aria-hidden="true">
      <rect
        x="26"
        y="22"
        width="108"
        height="72"
        rx="9"
        fill="currentColor"
        fillOpacity="0.03"
        stroke="currentColor"
        strokeOpacity="0.5"
        strokeWidth="1.6"
      />
      <line
        x1="26"
        y1="37"
        x2="134"
        y2="37"
        stroke="currentColor"
        strokeOpacity="0.5"
        strokeWidth="1.6"
      />
      <circle
        cx="35"
        cy="29.5"
        r="1.7"
        fill="currentColor"
        fillOpacity="0.55"
      />
      <circle
        cx="42"
        cy="29.5"
        r="1.7"
        fill="currentColor"
        fillOpacity="0.55"
      />
      <circle
        cx="49"
        cy="29.5"
        r="1.7"
        fill="currentColor"
        fillOpacity="0.55"
      />
      <line
        x1="38"
        y1="52"
        x2="92"
        y2="52"
        stroke="currentColor"
        strokeOpacity="0.28"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <line
        x1="38"
        y1="62"
        x2="74"
        y2="62"
        stroke="currentColor"
        strokeOpacity="0.28"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <line
        x1="38"
        y1="72"
        x2="84"
        y2="72"
        stroke="currentColor"
        strokeOpacity="0.28"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <g className="text-primary">
        <path
          d="M94 58c0-8.8 7.2-16 16-16s16 7.2 16 16-7.2 16-16 16h-6l-8 8v-9.4A15.9 15.9 0 0 1 94 58Z"
          fill="currentColor"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <circle cx="103.5" cy="58" r="1.9" fill="currentColor" />
        <circle cx="110" cy="58" r="1.9" fill="currentColor" />
        <circle cx="116.5" cy="58" r="1.9" fill="currentColor" />
      </g>
    </svg>
  )
}

export function VersionsIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 160 120"
      fill="none"
      className={cn(SVG, className)}
      aria-hidden="true">
      <line
        x1="46"
        y1="30"
        x2="46"
        y2="92"
        stroke="currentColor"
        strokeOpacity="0.4"
        strokeWidth="1.6"
      />
      {[24, 52, 80].map((y) => (
        <rect
          key={y}
          x="66"
          y={y}
          width="66"
          height="18"
          rx="5"
          fill="currentColor"
          fillOpacity="0.03"
          stroke="currentColor"
          strokeOpacity="0.5"
          strokeWidth="1.6"
        />
      ))}
      <line
        x1="73"
        y1="33"
        x2="105"
        y2="33"
        stroke="currentColor"
        strokeOpacity="0.3"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <line
        x1="73"
        y1="61"
        x2="114"
        y2="61"
        stroke="currentColor"
        strokeOpacity="0.3"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <line
        x1="73"
        y1="89"
        x2="99"
        y2="89"
        stroke="currentColor"
        strokeOpacity="0.3"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle
        cx="46"
        cy="61"
        r="4.5"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeOpacity="0.5"
        strokeWidth="1.6"
      />
      <circle
        cx="46"
        cy="89"
        r="4.5"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeOpacity="0.5"
        strokeWidth="1.6"
      />
      <g className="text-primary">
        <circle
          cx="46"
          cy="33"
          r="6.5"
          fill="currentColor"
          fillOpacity="0.16"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <path
          d="M43 33l2.2 2.2 4-4.4"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  )
}

export function AiIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 160 120"
      fill="none"
      className={cn(SVG, className)}
      aria-hidden="true">
      <path
        d="M40 34h64a12 12 0 0 1 12 12v26a12 12 0 0 1-12 12H70l-16 13V84H40a12 12 0 0 1-12-12V46a12 12 0 0 1 12-12Z"
        fill="currentColor"
        fillOpacity="0.03"
        stroke="currentColor"
        strokeOpacity="0.5"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <line
        x1="50"
        y1="52"
        x2="94"
        y2="52"
        stroke="currentColor"
        strokeOpacity="0.28"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <line
        x1="50"
        y1="63"
        x2="80"
        y2="63"
        stroke="currentColor"
        strokeOpacity="0.28"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <g className="text-primary">
        <path
          d="M104 39c1.7 6.7 3.3 8.3 10 10-6.7 1.7-8.3 3.3-10 10-1.7-6.7-3.3-8.3-10-10 6.7-1.7 8.3-3.3 10-10Z"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M120 60c0.9 3.6 1.8 4.5 5.4 5.4-3.6 0.9-4.5 1.8-5.4 5.4-0.9-3.6-1.8-4.5-5.4-5.4 3.6-0.9 4.5-1.8 5.4-5.4Z"
          fill="currentColor"
          fillOpacity="0.5"
        />
      </g>
    </svg>
  )
}

export function ChecklistIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 160 120"
      fill="none"
      className={cn(SVG, className)}
      aria-hidden="true">
      <rect
        x="40"
        y="24"
        width="80"
        height="72"
        rx="9"
        fill="currentColor"
        fillOpacity="0.03"
        stroke="currentColor"
        strokeOpacity="0.5"
        strokeWidth="1.6"
      />
      <g className="text-primary">
        <rect
          x="52"
          y="38"
          width="12"
          height="12"
          rx="3.5"
          fill="currentColor"
          fillOpacity="0.16"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <path
          d="M54.6 44l2.4 2.4 4.4-4.8"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <line
        x1="72"
        y1="44"
        x2="106"
        y2="44"
        stroke="currentColor"
        strokeOpacity="0.3"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <rect
        x="52"
        y="58"
        width="12"
        height="12"
        rx="3.5"
        stroke="currentColor"
        strokeOpacity="0.5"
        strokeWidth="1.6"
      />
      <line
        x1="72"
        y1="64"
        x2="100"
        y2="64"
        stroke="currentColor"
        strokeOpacity="0.3"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <rect
        x="52"
        y="78"
        width="12"
        height="12"
        rx="3.5"
        stroke="currentColor"
        strokeOpacity="0.5"
        strokeWidth="1.6"
      />
      <line
        x1="72"
        y1="84"
        x2="108"
        y2="84"
        stroke="currentColor"
        strokeOpacity="0.3"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  )
}
