"use client";

import { motion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { useI18n } from "@/lib/i18n";
import { DemoVideo } from "./DemoVideo";

export function Hero() {
  const { t } = useI18n();
  const ref = useRef<HTMLElement>(null);
  // gentle parallax: mockup drifts slower than the page
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });
  const mockupY = useTransform(scrollYProgress, [0, 1], [0, 90]);
  const orbY = useTransform(scrollYProgress, [0, 1], [0, 160]);

  return (
    <section ref={ref} className="relative overflow-hidden pb-28 pt-36 sm:pt-44">
      {/* backdrop: grid + drifting orbs */}
      <div className="bg-grid absolute inset-0 -z-20" />
      <motion.div style={{ y: orbY }} className="absolute inset-0 -z-10">
        <div className="animate-drift absolute -top-40 left-1/2 h-130 w-220 -translate-x-1/2 rounded-full bg-accent/[0.13] mask-fade-radial light:bg-accent/[0.22]" />
        <div className="absolute right-[8%] top-64 h-72 w-72 rounded-full bg-violet/[0.10] mask-fade-radial light:bg-violet/[0.18]" />
        <div className="absolute left-[6%] top-96 h-64 w-64 rounded-full bg-cyan/[0.07] mask-fade-radial light:bg-cyan/[0.14]" />
      </motion.div>

      {/* Above-the-fold text uses CSS entrance (animate-rise), not
          framer-motion: it must paint on first frame so the LCP element
          isn't blocked on JS hydration. Staggered via animation-delay. */}
      <div className="mx-auto max-w-4xl px-5 text-center">
        {/* badge */}
        <div
          className="animate-rise glass mx-auto flex w-fit items-center gap-2 rounded-full py-1.5 pl-1.5 pr-4"
          style={{ animationDelay: "0s" }}
        >
          <span className="rounded-full bg-accent/20 px-2.5 py-0.5 text-xs font-medium text-accent-soft">
            MCP
          </span>
          <span className="text-xs text-mist">{t("hero.badge")}</span>
        </div>

        {/* headline */}
        <h1 className="mt-7 text-5xl font-semibold leading-[1.06] tracking-tight sm:text-7xl">
          <span className="animate-rise block text-hi" style={{ animationDelay: "0.08s" }}>
            {t("hero.title.1")}
          </span>
          <span
            className="animate-rise text-gradient block"
            style={{ animationDelay: "0.16s" }}
          >
            {t("hero.title.2")}
          </span>
        </h1>

        <p
          className="animate-rise mx-auto mt-6 max-w-2xl text-base leading-relaxed text-mist sm:text-lg"
          style={{ animationDelay: "0.24s" }}
        >
          {t("hero.sub")}
        </p>

        {/* CTAs */}
        <div className="animate-rise" style={{ animationDelay: "0.32s" }}>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a
              href="https://app.markloop.tech/"
              target="_blank"
              rel="noopener noreferrer"
              className="group relative overflow-hidden rounded-full bg-accent px-7 py-3 text-sm font-medium text-white shadow-lg shadow-accent/30 transition-shadow duration-500 hover:shadow-accent/50"
            >
              {/* sheen sweep on hover — light moves, button doesn't */}
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full" />
              <span className="relative">{t("hero.cta.primary")}</span>
            </a>
            <a
              href="#how"
              className="rounded-full border border-edge/15 px-7 py-3 text-sm font-medium text-fog transition-colors duration-400 hover:border-accent-soft/50 hover:text-hi light:border-edge/30"
            >
              {t("hero.cta.secondary")}
            </a>
          </div>
          <p className="mt-4 text-xs text-mist/70">{t("hero.note")}</p>
        </div>
      </div>

      <motion.div style={{ y: mockupY }}>
        <DemoVideo />
      </motion.div>
    </section>
  );
}
