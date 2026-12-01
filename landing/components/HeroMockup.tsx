"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { EASE } from "./Reveal";

/* ——— tiny building blocks ——————————————————————————— */

function Pin({
  n,
  className,
  color = "bg-accent",
  delay = 0,
}: {
  n: number;
  className?: string;
  color?: string;
  delay?: number;
}) {
  return (
    <motion.div
      className={`absolute z-20 ${className}`}
      initial={{ opacity: 0, scale: 0.4 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 0.6, delay, ease: EASE }}
    >
      <span
        className={`animate-pulse-ring flex size-7 items-center justify-center rounded-full rounded-bl-sm ${color} text-xs font-semibold text-white shadow-lg shadow-accent/30 ring-2 ring-edge/20`}
      >
        {n}
      </span>
    </motion.div>
  );
}

function Avatar({ hue, label }: { hue: number; label: string }) {
  return (
    <span
      className="flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white ring-2 ring-panel"
      style={{
        background: `linear-gradient(135deg, hsl(${hue} 80% 55%), hsl(${hue + 40} 80% 45%))`,
      }}
    >
      {label}
    </span>
  );
}

function Skeleton({ className }: { className?: string }) {
  return <div className={`rounded-md bg-edge/[0.07] ${className}`} />;
}

/* ——— AI typing code line ————————————————————————————— */

const CODE = `<section class="hero gradient-mesh">`;

function TypingCode() {
  const reduced = useReducedMotion();
  const [len, setLen] = useState(reduced ? CODE.length : 0);

  useEffect(() => {
    if (reduced) return;
    let i = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      i = i >= CODE.length ? 0 : i + 1;
      setLen(i);
      // pause at the end of the line, then start over
      timer = setTimeout(tick, i === CODE.length ? 3200 : 65);
    };
    timer = setTimeout(tick, 600);
    return () => clearTimeout(timer);
  }, [reduced]);

  return (
    <code className="font-mono text-[11px] text-cyan">
      {CODE.slice(0, len)}
      <span className="animate-caret text-accent-soft">▍</span>
    </code>
  );
}

/* ——— the mockup ———————————————————————————————————— */

export function HeroMockup() {
  return (
    <div className="relative mx-auto mt-16 max-w-4xl px-5">
      {/* ambient glow behind the window */}
      <div className="absolute inset-x-10 top-6 -z-10 h-2/3 rounded-full bg-accent/14 mask-fade-radial" />

      {/* browser window */}
      <motion.div
        initial={{ opacity: 0, y: 60, filter: "blur(12px)" }}
        whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        viewport={{ once: true, margin: "-60px" }}
        transition={{ duration: 1.1, ease: EASE }}
        className="relative overflow-hidden rounded-2xl border border-edge/10 bg-panel shadow-2xl shadow-black/60 light:shadow-lg light:shadow-black/15"
      >
        {/* title bar */}
        <div className="flex items-center gap-2 border-b border-edge/[0.06] bg-panel-2/80 px-4 py-3">
          <span className="size-3 rounded-full bg-[#ff5f57]" />
          <span className="size-3 rounded-full bg-[#febc2e]" />
          <span className="size-3 rounded-full bg-[#28c840]" />
          <div className="mx-auto flex items-center gap-2 rounded-md bg-edge/[0.05] px-3 py-1 font-mono text-[11px] text-mist">
            <span className="size-1.5 rounded-full bg-cyan" />
            markloop.app/p/acme-checkout · v12
          </div>
          <span className="hidden rounded-md bg-accent/15 px-2 py-1 text-[10px] font-medium text-accent-soft sm:block">
            3 in loop
          </span>
        </div>

        {/* canvas: fake design being reviewed */}
        <div className="relative grid gap-4 p-6 sm:grid-cols-[1.6fr_1fr] sm:p-8">
          {/* left: the "design" */}
          <div className="relative space-y-4">
            <Pin n={1} className="left-[38%] top-2" delay={0.5} />
            <Pin n={2} className="bottom-[26%] left-4" color="bg-pink" delay={0.9} />

            {/* hero block of the fake page */}
            <div className="relative rounded-xl border border-edge/[0.06] bg-gradient-to-br from-accent/15 via-violet/10 to-transparent p-5">
              <Skeleton className="h-3 w-16 !bg-accent/30" />
              <Skeleton className="mt-3 h-5 w-3/4" />
              <Skeleton className="mt-2 h-5 w-1/2" />
              <div className="mt-4 flex gap-2">
                <Skeleton className="h-7 w-20 !bg-accent/40" />
                <Skeleton className="h-7 w-20" />
              </div>
              {/* AI selection outline */}
              <motion.div
                className="pointer-events-none absolute inset-0 rounded-xl border border-cyan/60"
                animate={{ opacity: [0, 1, 1, 0] }}
                transition={{ duration: 5, times: [0, 0.1, 0.85, 1], repeat: Infinity, repeatDelay: 1.5 }}
              >
                <span className="absolute -top-2.5 left-3 rounded-sm bg-cyan px-1.5 font-mono text-[9px] font-semibold text-ink">
                  section.hero
                </span>
              </motion.div>
            </div>

            {/* cards row */}
            <div className="grid grid-cols-3 gap-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="rounded-lg border border-edge/[0.06] bg-edge/[0.03] p-3"
                >
                  <Skeleton className="size-6 rounded-md !bg-violet/25" />
                  <Skeleton className="mt-2.5 h-2.5 w-4/5" />
                  <Skeleton className="mt-1.5 h-2.5 w-3/5" />
                </div>
              ))}
            </div>

            {/* AI rewriting bar */}
            <div className="flex items-center gap-3 rounded-lg border border-edge/[0.06] bg-ink/70 px-3.5 py-2.5">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-cyan opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-cyan" />
              </span>
              <TypingCode />
            </div>
          </div>

          {/* right: feedback thread */}
          <motion.aside
            initial={{ opacity: 0, x: 28 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.9, delay: 0.55, ease: EASE }}
            className="flex flex-col gap-3"
          >
            <div className="rounded-xl border border-edge/[0.07] bg-panel-2/70 p-3.5">
              <div className="flex items-center gap-2">
                <span className="flex size-5 items-center justify-center rounded-full rounded-bl-sm bg-accent text-[10px] font-semibold text-white">
                  1
                </span>
                <span className="text-[11px] font-medium text-fog">Hero section</span>
                <span className="ml-auto rounded-full bg-amber-400/15 px-2 py-0.5 text-[9px] font-medium text-amber-300 light:bg-amber-500/20 light:text-amber-700">
                  IN&nbsp;PROGRESS
                </span>
              </div>
              <div className="mt-3 flex gap-2.5">
                <Avatar hue={210} label="Q" />
                <p className="text-[11px] leading-relaxed text-mist">
                  Make the hero feel calmer — softer gradient, more space.
                </p>
              </div>
              <div className="mt-2.5 flex gap-2.5 border-l border-edge/[0.08] pl-3.5 ml-3">
                <Avatar hue={320} label="T" />
                <p className="text-[11px] leading-relaxed text-mist">
                  +1, and the CTA should breathe.
                </p>
              </div>
              <div className="mt-2.5 flex items-center gap-2.5 rounded-lg bg-accent/[0.08] p-2.5">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent to-cyan text-[9px] font-bold text-white">
                  AI
                </span>
                <p className="text-[11px] leading-relaxed text-accent-soft">
                  Applying fix — rewriting gradient & spacing…
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-edge/[0.07] bg-panel-2/70 p-3.5">
              <div className="flex items-center gap-2">
                <span className="flex size-5 items-center justify-center rounded-full rounded-bl-sm bg-pink text-[10px] font-semibold text-white">
                  2
                </span>
                <span className="text-[11px] font-medium text-fog">Feature cards</span>
                <span className="ml-auto rounded-full bg-emerald-400/15 px-2 py-0.5 text-[9px] font-medium text-emerald-300 light:bg-emerald-500/20 light:text-emerald-700">
                  VERIFIED ✓
                </span>
              </div>
              <div className="mt-3 flex gap-2.5">
                <Avatar hue={150} label="N" />
                <p className="text-[11px] leading-relaxed text-mist">
                  Icons feel off-brand — switch to outline style.
                </p>
              </div>
            </div>

            <div className="mt-auto hidden items-center justify-between rounded-xl border border-edge/[0.07] bg-panel-2/70 px-3.5 py-2.5 sm:flex">
              <span className="font-mono text-[10px] text-mist">v11 → v12</span>
              <span className="rounded-md bg-edge/[0.07] px-2 py-1 text-[10px] font-medium text-fog transition-colors duration-300 hover:bg-accent hover:text-white">
                Approve
              </span>
            </div>
          </motion.aside>
        </div>
      </motion.div>

      {/* floating MCP chip */}
      <motion.div
        className="animate-float absolute -left-2 top-1/3 hidden lg:block"
        initial={{ opacity: 0, scale: 0.7 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.8, delay: 1.1, ease: EASE }}
      >
        <div className="glass flex items-center gap-2 rounded-xl px-3.5 py-2.5 shadow-xl shadow-black/40">
          <span className="size-2 rounded-full bg-emerald-400" />
          <span className="font-mono text-[11px] text-fog">claude · MCP connected</span>
        </div>
      </motion.div>

      {/* floating loop-closed chip */}
      <motion.div
        className="animate-float-slow absolute -right-2 bottom-10 hidden lg:block"
        initial={{ opacity: 0, scale: 0.7 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.8, delay: 1.3, ease: EASE }}
      >
        <div className="glass flex items-center gap-2 rounded-xl px-3.5 py-2.5 shadow-xl shadow-black/40">
          <span className="text-cyan">↻</span>
          <span className="font-mono text-[11px] text-fog">loop closed in 4m 12s</span>
        </div>
      </motion.div>
    </div>
  );
}
