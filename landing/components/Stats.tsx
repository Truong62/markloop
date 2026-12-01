"use client";

import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useTransform,
} from "framer-motion";
import { useEffect, useRef } from "react";
import { useI18n } from "@/lib/i18n";
import { Reveal } from "./Reveal";

function Counter({
  to,
  suffix = "",
  prefix = "",
}: {
  to: number;
  suffix?: string;
  prefix?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) =>
    `${prefix}${Math.round(v).toLocaleString("en-US")}${suffix}`
  );

  useEffect(() => {
    if (!inView) return;
    const controls = animate(mv, to, {
      duration: 2.2,
      ease: [0.16, 1, 0.3, 1],
    });
    return () => controls.stop();
  }, [inView, mv, to]);

  return <motion.span ref={ref}>{text}</motion.span>;
}

const STATS = [
  { key: "1", to: 48200, suffix: "+" },
  { key: "2", to: 6, suffix: "×" },
  { key: "3", to: 31000, suffix: "+" },
  { key: "4", to: 1400, suffix: "+" },
] as const;

export function Stats() {
  const { t } = useI18n();
  return (
    <section className="border-y border-edge/[0.05] py-20 light:border-edge/[0.12]">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 text-center sm:grid-cols-2 lg:grid-cols-4">
        {STATS.map((s, i) => (
          <Reveal key={s.key} delay={i * 0.1}>
            <p className="text-gradient text-4xl font-semibold tracking-tight sm:text-5xl">
              <Counter to={s.to} suffix={s.suffix} />
            </p>
            <p className="mt-2 text-sm text-mist">{t(`stats.${s.key}.label`)}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
