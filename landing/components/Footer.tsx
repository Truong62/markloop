"use client";

import { useI18n } from "@/lib/i18n";
import { Logo } from "./Logo";

const COLS = [
  {
    title: "footer.product" as const,
    links: [
      { label: "Features", href: "/#features" },
      { label: "AI Agents", href: "/#agents" },
      { label: "Versions", href: "/#how" },
      { label: "Pricing", href: "/pricing" },
    ],
  },
  {
    title: "footer.company" as const,
    links: [
      { label: "About", href: "#" },
      { label: "Blog", href: "#" },
      { label: "Careers", href: "#" },
      { label: "Contact", href: "/contact" },
    ],
  },
  {
    title: "footer.resources" as const,
    links: [
      { label: "Docs", href: "#" },
      { label: "MCP Guide", href: "#" },
      { label: "API", href: "#" },
      { label: "Changelog", href: "#" },
    ],
  },
];

export function Footer() {
  const { t } = useI18n();
  return (
    <footer className="border-t border-edge/[0.05] py-14 light:border-edge/[0.12]">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 sm:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <Logo />
          <p className="mt-3 text-sm text-mist">{t("footer.tagline")}</p>
        </div>
        {COLS.map((col) => (
          <div key={col.title}>
            <p className="text-sm font-medium text-fog">{t(col.title)}</p>
            <ul className="mt-4 space-y-2.5">
              {col.links.map((l) => (
                <li key={l.label}>
                  <a
                    href={l.href}
                    className="text-sm text-mist transition-colors duration-300 hover:text-hi"
                  >
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mx-auto mt-12 flex max-w-6xl items-center justify-between border-t border-edge/[0.05] px-5 pt-6 light:border-edge/[0.12]">
        <p className="text-xs text-mist/60 light:text-mist/85">
          © 2026 Markloop. {t("footer.rights")}
        </p>
        <p className="font-mono text-xs text-mist/40 light:text-mist/70">mark → loop → ship</p>
      </div>
    </footer>
  );
}
