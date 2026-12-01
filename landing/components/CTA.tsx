"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { Reveal, RevealWords, EASE } from "./Reveal";
import { LogoMark } from "./Logo";

/** Floating glass chip — the layered-spill language of the hero mockup. */
function FloatChip({
  className,
  float = "animate-float",
  delay = 0,
  children,
}: {
  className?: string;
  float?: string;
  delay?: number;
  children: ReactNode;
}) {
  return (
    <motion.div
      className={`absolute z-10 hidden lg:block ${float} ${className}`}
      initial={{ opacity: 0, scale: 0.7 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.7, delay, ease: EASE }}
    >
      <div className="glass flex items-center gap-2 rounded-xl px-3.5 py-2.5 shadow-xl shadow-black/40 light:shadow-black/10">
        {children}
      </div>
    </motion.div>
  );
}

export function CTA() {
  const { t } = useI18n();
  return (
    <section id="cta" className="relative scroll-mt-24 overflow-hidden py-32">
      {/* layer 0: faint blueprint grid */}
      <div className="bg-grid absolute inset-0 -z-20" />

      {/* layer 1: slow rotating loop ring behind everything — rotation is
          CSS-driven and md+ only: animating this 620px layer every frame
          is too expensive for mobile GPUs */}
      <div className="absolute left-1/2 top-1/2 -z-10 -translate-x-1/2 -translate-y-1/2 text-edge/[0.04] light:text-edge/[0.07]">
        <div className="md:animate-spin-slow">
          <LogoMark size={620} mono />
        </div>
      </div>

      {/* layer 2: ambient glow */}
      <div className="absolute left-1/2 top-1/2 -z-10 h-90 w-150 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/[0.10] mask-fade-radial light:bg-accent/[0.18]" />

      {/* layer 3: floating story chips — a full loop orbiting the headline */}
      <FloatChip className="left-[10%] top-20" delay={0.5}>
        <span className="animate-pulse-ring flex size-6 shrink-0 items-center justify-center rounded-full rounded-bl-sm bg-accent text-[10px] font-semibold text-white">
          1
        </span>
        <span className="text-[11px] text-mist">Make the CTA breathe</span>
      </FloatChip>

      <FloatChip className="right-[9%] top-24" float="animate-float-slow" delay={0.65}>
        <span className="font-mono text-[11px] text-emerald-400">$</span>
        <span className="font-mono text-[11px] text-fog">
          claude mcp add markloop
        </span>
      </FloatChip>

      <FloatChip className="bottom-24 left-[12%]" float="animate-float-slow" delay={0.8}>
        <span className="font-mono text-[10px] text-mist">v11 → v12</span>
        <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[9px] font-medium text-emerald-300 light:bg-emerald-500/20 light:text-emerald-700">
          APPROVED ✓
        </span>
      </FloatChip>

      <FloatChip className="bottom-28 right-[11%]" delay={0.95}>
        <span className="text-cyan">↻</span>
        <span className="font-mono text-[11px] text-fog">
          loop closed in 4m 12s
        </span>
      </FloatChip>

      {/* layer 4: the message */}
      <div className="mx-auto max-w-3xl px-5 text-center">
        <h2 className="text-4xl font-semibold leading-[1.1] tracking-tight sm:text-6xl">
          <RevealWords text={t("cta.title")} className="text-hi" />
          <br />
          <RevealWords text={t("cta.title2")} className="text-gradient" delay={0.2} />
        </h2>
        <Reveal delay={0.35}>
          <p className="mx-auto mt-6 max-w-xl text-mist">{t("cta.sub")}</p>
        </Reveal>
        <Reveal delay={0.5}>
          <a
            href="https://app.markloop.tech/"
            target="_blank"
            rel="noopener noreferrer"
            className="group relative mt-10 inline-block overflow-hidden rounded-full bg-hi px-8 py-3.5 text-sm font-semibold text-ink shadow-2xl shadow-accent/20 transition-shadow duration-500 hover:shadow-accent/40"
          >
            <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-accent/20 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full" />
            <span className="relative">{t("cta.button")}</span>
          </a>
        </Reveal>
      </div>
    </section>
  );
}
