"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { Reveal } from "./Reveal";

const CONTACT_EMAIL = "markloop.dev@gmail.com";

const inputClass =
  "w-full rounded-xl border border-edge/10 bg-ink/50 px-4 py-3 text-sm text-fog outline-none transition-colors duration-300 placeholder:text-mist/50 focus:border-accent/60 light:border-edge/15";

export function ContactSection() {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");

  // opens Gmail compose pre-filled to the team inbox — the visitor sends from
  // their own account, so the landing page needs no mail backend
  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const subject = `[Markloop] ${name}`;
    const body = `${message}\n\n— ${name} <${email}>`;
    const url =
      `https://mail.google.com/mail/?view=cm&fs=1&to=${CONTACT_EMAIL}` +
      `&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <section className="relative overflow-hidden pb-24 pt-36">
      <div className="bg-grid absolute inset-0 -z-20" />
      <div className="absolute left-1/2 top-0 -z-10 h-80 w-200 -translate-x-1/2 rounded-full bg-accent/[0.07] blur-[120px] light:bg-accent/[0.10]" />

      <div className="mx-auto max-w-xl px-5">
        <Reveal className="text-center">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-soft">
            {t("contact.kicker")}
          </p>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-hi sm:text-5xl">
            {t("contact.title")}
          </h1>
          <p className="mt-4 text-mist">{t("contact.sub")}</p>
        </Reveal>

        <Reveal delay={0.15}>
          <form onSubmit={onSubmit} className="glass mt-12 space-y-4 rounded-2xl p-7">
            <div>
              <label htmlFor="contact-name" className="mb-1.5 block text-sm text-fog">
                {t("contact.name")}
              </label>
              <input
                id="contact-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="contact-email" className="mb-1.5 block text-sm text-fog">
                {t("contact.email")}
              </label>
              <input
                id="contact-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="contact-message" className="mb-1.5 block text-sm text-fog">
                {t("contact.message")}
              </label>
              <textarea
                id="contact-message"
                required
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t("contact.placeholder")}
                className={`${inputClass} resize-y`}
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-full bg-hi py-3 text-sm font-semibold text-ink transition-colors duration-300 hover:bg-accent-soft hover:text-white"
            >
              {t("contact.send")}
            </button>
            <p className="text-center text-xs text-mist/70">{t("contact.hint")}</p>
          </form>
        </Reveal>

        <Reveal delay={0.25}>
          <p className="mt-6 text-center text-sm text-mist">
            {t("contact.direct")}{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="text-hi underline decoration-edge/30 underline-offset-4 transition-colors duration-300 hover:decoration-accent"
            >
              {CONTACT_EMAIL}
            </a>
          </p>
        </Reveal>
      </div>
    </section>
  );
}
