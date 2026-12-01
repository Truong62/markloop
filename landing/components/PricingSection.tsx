"use client";

import Link from "next/link";
import { useCallback } from "react";
import { useI18n } from "@/lib/i18n";
import { formatBytes, formatPrice, PRICING_PLANS, type Plan } from "@/lib/plans";
import { Reveal } from "./Reveal";

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="mt-0.5 size-4 shrink-0 text-accent-soft"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 13l4 4 10-10" />
    </svg>
  );
}

export function PricingSection() {
  const { t } = useI18n();

  // same cursor-following glow as the Features cards (CSS vars read by .glow-card)
  const onMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
  }, []);

  const featureLines = (p: Plan): string[] => {
    const lines: string[] = [];
    if (p.maxProjects !== null) {
      lines.push(t("pricing.f.projects").replace("{n}", String(p.maxProjects)));
    }
    if (!p.features.canUseAiFix || p.maxAiFixesMonthly === 0) {
      lines.push(t("pricing.f.aiFixesNone"));
    } else if (p.maxAiFixesMonthly === null) {
      lines.push(t("pricing.f.aiFixesUnlimited"));
    } else {
      lines.push(t("pricing.f.aiFixes").replace("{n}", String(p.maxAiFixesMonthly)));
    }
    if (p.maxStorageBytes !== null) {
      lines.push(t("pricing.f.storage").replace("{size}", formatBytes(p.maxStorageBytes)));
    }
    if (p.maxApiKeys !== null) {
      lines.push(
        p.maxApiKeys === 1
          ? t("pricing.f.apiKeyOne")
          : t("pricing.f.apiKeys").replace("{n}", String(p.maxApiKeys))
      );
    }
    lines.push(p.features.canCreateVersion ? t("pricing.f.versions") : t("pricing.f.versionsNone"));
    if (p.features.canWatch) {
      lines.push(
        p.maxConcurrentWatch === null
          ? t("pricing.f.watchUnlimited")
          : t("pricing.f.watch").replace("{n}", String(p.maxConcurrentWatch))
      );
    }
    return lines;
  };

  return (
    <section className="relative overflow-hidden pb-24 pt-36">
      <div className="bg-grid absolute inset-0 -z-20" />
      <div className="absolute left-1/2 top-0 -z-10 h-80 w-200 -translate-x-1/2 rounded-full bg-accent/[0.07] blur-[120px] light:bg-accent/[0.10]" />

      <div className="mx-auto max-w-6xl px-5">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-soft">
            {t("pricing.kicker")}
          </p>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-hi sm:text-5xl">
            {t("pricing.title")}
          </h1>
          <p className="mt-4 text-mist">{t("pricing.sub")}</p>
        </Reveal>

        <div className="mt-16 grid items-stretch gap-5 md:grid-cols-3">
          {PRICING_PLANS.map((plan, i) => {
            const popular = plan.tier === "PRO";
            return (
              <Reveal key={plan.tier} delay={i * 0.12} className="h-full">
                <div
                  onMouseMove={onMove}
                  className={`glow-card relative flex h-full flex-col rounded-2xl p-7 ${
                    popular ? "ring-1 ring-accent/40" : ""
                  }`}
                >
                  {popular && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-accent px-3 py-1 text-[11px] font-semibold text-white">
                      {t("pricing.popular")}
                    </span>
                  )}
                  <div className="relative z-10 flex h-full flex-col">
                    <h2 className="text-lg font-medium text-hi">{plan.name}</h2>
                    <p className="mt-3">
                      <span className="text-4xl font-semibold tracking-tight text-hi">
                        {formatPrice(plan.priceMonthly)}
                      </span>
                      <span className="ml-1 text-sm text-mist">{t("pricing.perMonth")}</span>
                    </p>
                    <ul className="mt-6 space-y-2.5">
                      {featureLines(plan).map((line) => (
                        <li key={line} className="flex items-start gap-2 text-sm text-mist">
                          <CheckIcon />
                          {line}
                        </li>
                      ))}
                    </ul>
                    <Link
                      href="/#cta"
                      className="mt-auto block pt-8 text-center text-sm font-semibold"
                    >
                      <span
                        className={`block rounded-full px-4 py-2.5 transition-colors duration-300 ${
                          popular
                            ? "bg-hi text-ink hover:bg-accent-soft hover:text-white"
                            : "glass text-fog hover:text-hi"
                        }`}
                      >
                        {t("pricing.cta")}
                      </span>
                    </Link>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>

        <Reveal delay={0.3}>
          <p className="mt-10 text-center text-xs text-mist/70">{t("pricing.note")}</p>
        </Reveal>
      </div>
    </section>
  );
}
