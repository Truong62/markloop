"use client";

import { motion } from "framer-motion";
import { useI18n } from "@/lib/i18n";
import { Reveal, EASE } from "./Reveal";

const STEPS = [
  { key: "1", color: "var(--c-blue)", icon: "📍" },
  { key: "2", color: "var(--c-violet)", icon: "💬" },
  { key: "3", color: "var(--c-cyan)", icon: "✦" },
  { key: "4", color: "var(--c-green)", icon: "✓" },
] as const;

function StepIcon({ step }: { step: (typeof STEPS)[number] }) {
  // minimal line icons drawn inline so they match the aesthetic
  // (stroke goes through `style` so CSS vars resolve per theme)
  const common = {
    fill: "none",
    style: { stroke: step.color },
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  switch (step.key) {
    case "1": // pin
      return (
        <svg viewBox="0 0 24 24" className="size-6" {...common}>
          <path d="M12 21s-6.5-5.2-6.5-10A6.5 6.5 0 0 1 12 4.5 6.5 6.5 0 0 1 18.5 11c0 4.8-6.5 10-6.5 10Z" />
          <circle cx="12" cy="11" r="2.2" />
        </svg>
      );
    case "2": // thread
      return (
        <svg viewBox="0 0 24 24" className="size-6" {...common}>
          <path d="M20 12a8 8 0 1 0-3.2 6.4L20 20l-1-3.4A7.9 7.9 0 0 0 20 12Z" />
          <path d="M8.5 11h7M8.5 14.2h4.5" />
        </svg>
      );
    case "3": // spark
      return (
        <svg viewBox="0 0 24 24" className="size-6" {...common}>
          <path d="M12 3v4.2M12 16.8V21M3 12h4.2M16.8 12H21M5.8 5.8l3 3M15.2 15.2l3 3M18.2 5.8l-3 3M8.8 15.2l-3 3" />
        </svg>
      );
    default: // check in loop
      return (
        <svg viewBox="0 0 24 24" className="size-6" {...common}>
          <path d="M21 12a9 9 0 1 1-3.5-7.1" />
          <path d="M9 12.5l2.4 2.4L21 5.5" />
        </svg>
      );
  }
}

export function Loop() {
  const { t } = useI18n();

  return (
    <section id="how" className="relative scroll-mt-24 py-28">
      <div className="mx-auto max-w-6xl px-5">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-soft">
            {t("loop.kicker")}
          </p>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight text-hi sm:text-5xl">
            {t("loop.title")}
          </h2>
          <p className="mt-4 text-mist">{t("loop.sub")}</p>
        </Reveal>

        <div className="relative mt-16">
          {/* connecting line that draws itself across the steps */}
          <svg
            className="absolute left-0 right-0 top-10 hidden h-0.5 w-full lg:block"
            preserveAspectRatio="none"
            viewBox="0 0 100 1"
          >
            <motion.line
              x1="6"
              y1="0.5"
              x2="94"
              y2="0.5"
              stroke="url(#loop-line)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
              initial={{ pathLength: 0 }}
              whileInView={{ pathLength: 1 }}
              viewport={{ once: true, margin: "-100px" }}
              transition={{ duration: 1.6, ease: "easeInOut", delay: 0.3 }}
            />
            <defs>
              <linearGradient id="loop-line" x1="0" x2="1" y1="0" y2="0">
                <stop offset="0%" stopColor="#1c8af8" />
                <stop offset="50%" stopColor="#a78bfa" />
                <stop offset="100%" stopColor="#34d399" />
              </linearGradient>
            </defs>
          </svg>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, i) => (
              <motion.div
                key={step.key}
                initial={{ opacity: 0, y: 32, filter: "blur(8px)" }}
                whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                viewport={{ once: true, margin: "-80px" }}
                transition={{ duration: 0.8, delay: i * 0.14, ease: EASE }}
                className="glow-card rounded-2xl p-6"
              >
                <div
                  className="relative z-10 flex size-12 items-center justify-center rounded-xl border border-edge/[0.08] light:border-edge/[0.15]"
                  style={{
                    background: `color-mix(in srgb, ${step.color} var(--tint), transparent)`,
                  }}
                >
                  <StepIcon step={step} />
                </div>
                <div className="mt-5 flex items-baseline gap-2.5">
                  <span className="font-mono text-xs text-mist/60">
                    0{i + 1}
                  </span>
                  <h3 className="text-lg font-medium text-hi">
                    {t(`loop.${step.key}.title`)}
                  </h3>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-mist">
                  {t(`loop.${step.key}.desc`)}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
