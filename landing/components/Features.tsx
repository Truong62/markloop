"use client";

import { useCallback } from "react";
import { useI18n } from "@/lib/i18n";
import { Reveal } from "./Reveal";

const CARDS = [
  { key: "1", accent: "var(--c-blue)", span: "lg:col-span-2" },
  { key: "2", accent: "var(--c-violet)", span: "" },
  { key: "3", accent: "var(--c-cyan)", span: "" },
  { key: "4", accent: "var(--c-green)", span: "" },
  { key: "5", accent: "var(--c-pink)", span: "" },
  { key: "6", accent: "var(--c-sky)", span: "lg:col-span-2" },
] as const;

function CardArt({ k, accent }: { k: string; accent: string }) {
  // small abstract illustrations, one per card
  switch (k) {
    case "1": // mini canvas — layered like the hero mockup
      return (
        <div className="relative mt-6">
          <div className="dark-island relative overflow-hidden rounded-lg border border-white/[0.06] bg-ink/60 light:bg-ink">
          {/* mini title bar */}
          <div className="flex items-center gap-1.5 border-b border-white/[0.06] bg-panel-2/80 px-2.5 py-1.5">
            <span className="size-1.5 rounded-full bg-[#ff5f57]" />
            <span className="size-1.5 rounded-full bg-[#febc2e]" />
            <span className="size-1.5 rounded-full bg-[#28c840]" />
            <span className="mx-auto rounded bg-white/[0.05] px-2 py-0.5 font-mono text-[8px] text-mist">
              acme.app · v12
            </span>
          </div>

          {/* mini canvas: design + thread, like the hero */}
          <div className="relative grid grid-cols-[1.5fr_1fr] gap-2 p-2.5">
            {/* left: the "design" being reviewed */}
            <div className="relative">
              <div className="relative rounded-md border border-white/[0.06] bg-gradient-to-br from-accent/15 via-violet/10 to-transparent p-2">
                <div className="h-1.5 w-8 rounded-sm bg-accent/40" />
                <div className="mt-1.5 h-2 w-3/4 rounded-sm bg-white/10" />
                <div className="mt-1 h-2 w-1/2 rounded-sm bg-white/10" />
                <div className="mt-2 flex gap-1">
                  <div
                    className="h-3.5 w-9 rounded-sm"
                    style={{
                      background: `color-mix(in srgb, ${accent} 40%, transparent)`,
                    }}
                  />
                  <div className="h-3.5 w-9 rounded-sm bg-white/[0.08]" />
                </div>
                {/* selection outline + element label */}
                <span className="pointer-events-none absolute inset-0 rounded-md border border-cyan/60">
                  <span className="absolute -top-1.5 left-2 rounded-[2px] bg-cyan px-1 font-mono text-[7px] font-semibold text-ink">
                    section.hero
                  </span>
                </span>
              </div>
              {/* anchored pin */}
              <span
                className="animate-pulse-ring absolute right-[28%] top-[34%] z-10 flex size-5 items-center justify-center rounded-full rounded-bl-sm text-[9px] font-bold text-white ring-1 ring-white/20"
                style={{ background: accent }}
              >
                1
              </span>
            </div>

            {/* right: mini feedback thread */}
            <div className="rounded-md border border-white/[0.07] bg-panel-2/70 p-2">
              <div className="flex items-center gap-1">
                <span
                  className="flex size-3.5 items-center justify-center rounded-full rounded-bl-sm text-[7px] font-bold text-white"
                  style={{ background: accent }}
                >
                  1
                </span>
                <span className="h-1.5 w-10 rounded-sm bg-white/10" />
              </div>
              <div className="mt-1.5 space-y-1">
                <div className="h-1.5 w-full rounded-sm bg-white/[0.08]" />
                <div className="h-1.5 w-4/5 rounded-sm bg-white/[0.08]" />
              </div>
              <span className="mt-1.5 inline-block rounded-full bg-emerald-400/15 px-1.5 py-0.5 text-[7px] font-medium text-emerald-300">
                RESOLVED ✓
              </span>
            </div>
          </div>
          </div>

          {/* floating chips — spill over the window edges, theme-aware like the hero */}
          <div className="animate-float absolute -bottom-3 -left-3 z-10">
            <div className="glass flex items-center gap-1.5 rounded-lg px-2 py-1.5 shadow-lg shadow-black/30 light:shadow-black/10">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              <span className="font-mono text-[8px] text-fog">claude · MCP</span>
            </div>
          </div>
          <div className="animate-float-slow absolute -right-2 -top-3 z-10">
            <div className="glass flex items-center gap-1.5 rounded-lg px-2 py-1.5 shadow-lg shadow-black/30 light:shadow-black/10">
              <span className="text-[9px] text-cyan">↻</span>
              <span className="font-mono text-[8px] text-fog">loop closed</span>
            </div>
          </div>
        </div>
      );
    case "3": // MCP terminal
      return (
        <div className="dark-island mt-6 rounded-lg border border-white/[0.06] bg-ink/60 p-3 font-mono text-[10px] leading-relaxed light:bg-ink">
          <p className="text-mist/70">$ claude mcp add markloop</p>
          <p style={{ color: accent }}>✓ connected · 3 pins waiting</p>
          <p className="text-mist/70">→ applying fix to section.hero…</p>
        </div>
      );
    case "4": // versions
      return (
        <div className="mt-6 flex items-center gap-2 font-mono text-[10px]">
          {["v10", "v11", "v12"].map((v, i) => (
            <span key={v} className="flex items-center gap-2">
              <span
                className="rounded-md border px-2 py-1"
                style={{
                  borderColor:
                    i === 2
                      ? `color-mix(in srgb, ${accent} 56%, transparent)`
                      : "var(--color-line-2)",
                  color: i === 2 ? accent : "var(--color-mist)",
                  background:
                    i === 2
                      ? `color-mix(in srgb, ${accent} var(--tint), transparent)`
                      : "transparent",
                }}
              >
                {v}
              </span>
              {i < 2 && <span className="text-mist/40">→</span>}
            </span>
          ))}
          <span className="ml-1 text-emerald-300/90 light:text-emerald-600">approved ✓</span>
        </div>
      );
    default:
      return null;
  }
}

export function Features() {
  const { t } = useI18n();

  // track mouse so the card glow follows the cursor (CSS vars read by .glow-card)
  const onMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
  }, []);

  return (
    <section id="features" className="relative scroll-mt-24 overflow-hidden py-28">
      {/* soft section glow */}
      <div className="absolute left-1/2 top-0 -z-10 h-80 w-200 -translate-x-1/2 rounded-full bg-violet/[0.06] mask-fade-radial light:bg-accent/[0.08]" />

      <div className="mx-auto max-w-6xl px-5">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-soft">
            {t("features.kicker")}
          </p>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight text-hi sm:text-5xl">
            {t("features.title")}
          </h2>
          <p className="mt-4 text-mist">{t("features.sub")}</p>
        </Reveal>

        <div className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {CARDS.map((card, i) => (
            <Reveal
              key={card.key}
              delay={(i % 4) * 0.1}
              className={card.span}
            >
              <div
                onMouseMove={onMove}
                id={card.key === "3" ? "agents" : undefined}
                className="glow-card h-full rounded-2xl p-6"
              >
                <div className="relative z-10">
                  {/* tinted icon chip anchors the card's accent — same system
                      as the Loop step icons */}
                  <span
                    className="flex size-9 items-center justify-center rounded-lg border border-edge/[0.06] light:border-edge/10"
                    style={{
                      background: `color-mix(in srgb, ${card.accent} var(--tint), transparent)`,
                    }}
                  >
                    <span
                      className="size-2.5 rounded-full"
                      style={{
                        background: card.accent,
                        boxShadow: `0 0 14px color-mix(in srgb, ${card.accent} 50%, transparent)`,
                      }}
                    />
                  </span>
                  <h3 className="mt-4 text-lg font-medium text-hi">
                    {t(`features.${card.key}.title`)}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-mist">
                    {t(`features.${card.key}.desc`)}
                  </p>
                  <CardArt k={card.key} accent={card.accent} />
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
