"use client";

import { useI18n } from "@/lib/i18n";
import { Reveal } from "./Reveal";
import { HeroMockup } from "./HeroMockup";

/** The animated canvas mockup, reframed as its own section — the hero now
 *  leads with the real demo video. */
export function LiveCanvas() {
  const { t } = useI18n();

  return (
    <section className="relative overflow-hidden py-28">
      {/* soft section glow */}
      <div className="absolute left-1/2 top-24 -z-10 h-80 w-200 -translate-x-1/2 rounded-full bg-cyan/[0.05] mask-fade-radial light:bg-cyan/[0.12]" />

      <div className="mx-auto max-w-2xl px-5 text-center">
        <Reveal>
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-soft">
            {t("canvas.kicker")}
          </p>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight text-hi sm:text-5xl">
            {t("canvas.title")}
          </h2>
          <p className="mt-4 text-mist">{t("canvas.sub")}</p>
        </Reveal>
      </div>

      <HeroMockup />
    </section>
  );
}
