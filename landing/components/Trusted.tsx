"use client";

import { useI18n } from "@/lib/i18n";
import { Reveal } from "./Reveal";

const NAMES = [
  "Nimbus Labs",
  "Hexframe",
  "Quantica",
  "Orbital",
  "Polyform",
  "Acme Studio",
  "Northwind",
  "Vectorial",
];

export function Trusted() {
  const { t } = useI18n();
  const row = [...NAMES, ...NAMES]; // duplicated for seamless loop

  return (
    <section className="border-y border-edge/[0.05] py-10 light:border-edge/[0.12]">
      <Reveal>
        <p className="text-center text-xs uppercase tracking-[0.2em] text-mist/60">
          {t("trusted.label")}
        </p>
        <div className="mask-fade-x mx-auto mt-7 max-w-5xl overflow-hidden">
          <div className="animate-marquee flex w-max items-center gap-16 pr-16">
            {row.map((name, i) => (
              <span
                key={i}
                className="whitespace-nowrap font-mono text-sm text-mist/50 transition-colors duration-500 hover:text-fog light:text-mist/80"
              >
                {name}
              </span>
            ))}
          </div>
        </div>
      </Reveal>
    </section>
  );
}
