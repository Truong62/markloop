"use client";

import {
  AnimatePresence,
  motion,
  useScroll,
  useTransform,
} from "framer-motion";
import Link from "next/link";
import { useState } from "react";
import { LOCALES, useI18n } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { Logo } from "./Logo";

const MotionLink = motion.create(Link);

function ThemeIcon({ light }: { light: boolean }) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  return light ? (
    // sun
    <svg viewBox="0 0 24 24" className="size-4" {...common}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8" />
    </svg>
  ) : (
    // moon
    <svg viewBox="0 0 24 24" className="size-4" {...common}>
      <path d="M20 13.5A8 8 0 1 1 10.5 4 6.5 6.5 0 0 0 20 13.5Z" />
    </svg>
  );
}

export function Navbar() {
  const { t, locale, setLocale } = useI18n();
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const { scrollY } = useScroll();
  const bg = useTransform(
    scrollY,
    [0, 80],
    theme === "light"
      ? ["rgba(255,254,253,0)", "rgba(255,254,253,0.11)"]
      : ["rgba(9,10,11,0)", "rgba(9,10,11,0.09)"]
  );
  const borderColor = useTransform(
    scrollY,
    [0, 80],
    theme === "light"
      ? ["rgba(26,24,20,0)", "rgba(26,24,20,0.1)"]
      : ["rgba(255,255,255,0)", "rgba(255,255,255,0.07)"]
  );
  // liquid glass: blur + saturation materialize as you scroll
  const backdropFilter = useTransform(
    scrollY,
    [0, 80],
    ["blur(0px) saturate(100%)", "blur(26px) saturate(180%)"]
  );

  // "/#…" (not "#…") so anchors also work from /pricing and /contact
  const links = [
    { href: "/#features", label: t("nav.features") },
    { href: "/#how", label: t("nav.how") },
    { href: "/#agents", label: t("nav.agents") },
    { href: "/pricing", label: t("nav.pricing") },
    { href: "/contact", label: t("nav.contact") },
  ];

  return (
    <motion.header
      style={{
        backgroundColor: bg,
        borderColor,
        backdropFilter,
        WebkitBackdropFilter: backdropFilter,
      }}
      className="fixed inset-x-0 top-0 z-50 border-b"
    >
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link href="/" aria-label="Markloop home">
          <Logo />
        </Link>

        <div className="hidden items-center gap-8 md:flex">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="text-sm text-mist transition-colors duration-300 hover:text-hi"
            >
              {l.label}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-3">
          {/* Language switcher */}
          <div className="glass flex items-center gap-0.5 rounded-full p-0.5">
            {LOCALES.map((l) => (
              <button
                key={l.code}
                onClick={() => setLocale(l.code)}
                className={`relative rounded-full px-2.5 py-1 text-xs transition-colors duration-300 ${
                  locale === l.code
                    ? "text-hi"
                    : "text-mist hover:text-hi"
                }`}
              >
                {locale === l.code && (
                  <motion.span
                    layoutId="lang-pill"
                    className="absolute inset-0 rounded-full bg-edge/10 ring-1 ring-edge/15"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  />
                )}
                <span className="relative">{l.label}</span>
              </button>
            ))}
          </div>

          {/* Theme toggle */}
          <button
            onClick={toggle}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="glass flex size-8 items-center justify-center rounded-full text-mist transition-colors duration-300 hover:text-hi"
          >
            <motion.span
              key={theme}
              initial={{ rotate: -90, opacity: 0, scale: 0.6 }}
              animate={{ rotate: 0, opacity: 1, scale: 1 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              className="flex"
            >
              <ThemeIcon light={theme === "light"} />
            </motion.span>
          </button>

          <a
            href="https://app.markloop.tech/"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden rounded-full bg-hi px-4 py-1.5 text-sm font-medium text-ink transition-colors duration-300 hover:bg-accent-soft hover:text-white sm:block"
          >
            {t("nav.cta")}
          </a>

          {/* Mobile menu toggle — two lines that morph into an X */}
          <button
            onClick={() => setOpen(!open)}
            aria-label="Menu"
            aria-expanded={open}
            className="relative flex size-9 items-center justify-center md:hidden"
          >
            <motion.span
              animate={open ? { rotate: 45, y: 0 } : { rotate: 0, y: -3.5 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="absolute h-px w-4.5 bg-fog"
            />
            <motion.span
              animate={open ? { rotate: -45, y: 0 } : { rotate: 0, y: 3.5 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="absolute h-px w-4.5 bg-fog"
            />
          </button>
        </div>
      </nav>

      {/* Mobile menu panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.21, 0.47, 0.32, 0.98] }}
            className="overflow-hidden border-t border-edge/[0.06] bg-ink/90 backdrop-blur-xl md:hidden"
          >
            <div className="flex flex-col gap-1 px-5 py-4">
              {links.map((l, i) => (
                <MotionLink
                  key={l.href}
                  href={l.href}
                  onClick={() => setOpen(false)}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.08 + i * 0.06, duration: 0.35 }}
                  className="rounded-lg px-3 py-2.5 text-[15px] text-fog transition-colors duration-300 hover:bg-edge/[0.05]"
                >
                  {l.label}
                </MotionLink>
              ))}
              <motion.a
                href="https://app.markloop.tech/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpen(false)}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.26, duration: 0.35 }}
                className="mt-2 rounded-full bg-hi px-4 py-2.5 text-center text-sm font-medium text-ink"
              >
                {t("nav.cta")}
              </motion.a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
}
