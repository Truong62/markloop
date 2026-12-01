"use client";

import Image from "next/image";
import {
  AnimatePresence,
  motion,
  useScroll,
  useTransform,
} from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { Reveal, EASE } from "./Reveal";

const SLIDES = [
  // contain: true for slides whose aspect differs from the 16:10 stage,
  // so no text is cropped — letterboxed on a matching dark backdrop
  { src: "/image/1.png", tab: "showcase.tab1", contain: false },
  { src: "/image/2.png", tab: "showcase.tab2", contain: true },
  { src: "/image/3.png", tab: "showcase.tab3", contain: false },
] as const;

const DWELL = 6; // seconds per slide

export function Showcase() {
  const { t } = useI18n();
  const [active, setActive] = useState(0);
  const frameRef = useRef<HTMLDivElement>(null);

  // auto-advance; restarts whenever the slide changes (incl. manual clicks)
  useEffect(() => {
    const id = setTimeout(
      () => setActive((a) => (a + 1) % SLIDES.length),
      DWELL * 1000
    );
    return () => clearTimeout(id);
  }, [active]);

  // the frame eases up and into full scale as it scrolls in
  const { scrollYProgress } = useScroll({
    target: frameRef,
    offset: ["start end", "center center"],
  });
  const scale = useTransform(scrollYProgress, [0, 1], [0.96, 1]);
  const y = useTransform(scrollYProgress, [0, 1], [36, 0]);

  return (
    <section className="relative overflow-hidden pb-28">
      <div className="absolute left-1/2 top-32 -z-10 h-96 w-[56rem] max-w-full -translate-x-1/2 rounded-full bg-accent/[0.07] mask-fade-radial light:bg-accent/[0.14]" />

      <div className="mx-auto max-w-5xl px-5">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-soft">
            {t("showcase.kicker")}
          </p>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight text-hi sm:text-5xl">
            {t("showcase.title")}
          </h2>
        </Reveal>

        {/* tabs */}
        <Reveal delay={0.15}>
          <div className="mt-10 flex items-center justify-center gap-2 sm:gap-6">
            {SLIDES.map((s, i) => (
              <button
                key={s.src}
                onClick={() => setActive(i)}
                className="group relative px-2 pb-3 sm:px-3"
              >
                <span
                  className={`flex items-center gap-2 text-xs transition-colors duration-400 sm:text-sm ${
                    active === i ? "text-hi" : "text-mist/60 group-hover:text-mist light:text-mist/80"
                  }`}
                >
                  <span className="font-mono text-[10px]">0{i + 1}</span>
                  {t(s.tab)}
                </span>
                {/* hairline track + animated progress on the active tab */}
                <span className="absolute inset-x-2 bottom-0 h-px bg-edge/[0.08] sm:inset-x-3 light:bg-edge/[0.18]" />
                {active === i && (
                  <motion.span
                    key={`progress-${active}`}
                    className="absolute bottom-0 left-2 h-px bg-gradient-to-r from-accent to-cyan sm:left-3"
                    initial={{ width: "0%" }}
                    animate={{ width: "calc(100% - 1rem)" }}
                    transition={{ duration: DWELL, ease: "linear" }}
                  />
                )}
              </button>
            ))}
          </div>
        </Reveal>

        {/* viewer */}
        <motion.div
          ref={frameRef}
          style={{ scale, y }}
          className="dark-island relative mt-6 overflow-hidden rounded-2xl border border-white/10 bg-panel shadow-2xl shadow-black/60"
        >
          {/* fixed-ratio stage so slides of different ratios crossfade without height jumps */}
          <div className="relative aspect-[16/10] w-full">
            <AnimatePresence mode="sync">
              <motion.div
                key={active}
                className="absolute inset-0"
                style={{ background: "#05070d" }}
                initial={{ opacity: 0, scale: 1.03, filter: "blur(10px)" }}
                animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                exit={{ opacity: 0, transition: { duration: 0.5 } }}
                transition={{ duration: 0.9, ease: EASE }}
              >
                <Image
                  src={SLIDES[active].src}
                  alt={`Markloop — ${t(SLIDES[active].tab)}`}
                  fill
                  sizes="(max-width: 1024px) 100vw, 984px"
                  className={SLIDES[active].contain ? "object-contain" : "object-cover"}
                  priority={active === 0}
                />
              </motion.div>
            </AnimatePresence>

            {/* hairline highlight + soft inner vignette so slides sit into the page */}
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px bg-gradient-to-r from-transparent via-accent-soft/50 to-transparent" />
            <div className="pointer-events-none absolute inset-0 z-10 rounded-2xl shadow-[inset_0_0_60px_rgba(9,10,11,0.55)]" />
          </div>
        </motion.div>
      </div>
    </section>
  );
}
