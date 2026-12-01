export function LogoMark({
  size = 28,
  mono = false,
}: {
  size?: number;
  /** mono renders everything in currentColor — for faint watermark use */
  mono?: boolean;
}) {
  const id = mono ? undefined : "ml-loop";
  const stroke = mono ? "currentColor" : `url(#${id})`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 1024 1024"
      fill="none"
      aria-hidden
    >
      {!mono && (
        <defs>
          <linearGradient id={id} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0080F0" />
            <stop offset="60%" stopColor="#1C8AF8" />
            <stop offset="100%" stopColor="#22D3EE" />
          </linearGradient>
        </defs>
      )}
      <path
        d="M 738.5 472 A 230 230 0 1 1 609.2 303.6"
        stroke={stroke}
        strokeWidth="96"
        strokeLinecap="round"
      />
      <g transform="translate(609.2 303.6) rotate(25)">
        <path d="M -8 -78 L 120 0 L -8 78 Z" fill={mono ? "currentColor" : "#22D3EE"} />
      </g>
      <circle cx="512" cy="512" r="108" fill="currentColor" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5 text-hi">
      <LogoMark />
      <span className="text-[17px] font-semibold tracking-tight">
        Markloop
      </span>
    </span>
  );
}
