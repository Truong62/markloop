# Markloop — Landing Page

Landing page for **Markloop**, the collaborative canvas for real HTML: pin
feedback on live elements, discuss in threads, and let MCP-native AI agents
apply the fixes — vibe design, not pixel pushing.

Built with **Next.js 16** (App Router) · **Tailwind CSS 4** · **Framer Motion**.

## Run

```bash
npm install
npm run dev          # development, http://localhost:3000
PORT=8386 npm run dev  # custom port

npm run build        # production build
PORT=8386 npm start  # serve production build
```

## Features

- **i18n** — EN / VI / 中文, client-side switcher in the navbar, persisted to
  `localStorage` (`lib/i18n.tsx` holds all dictionaries)
- **Scroll-driven motion** — blur-fade reveals, per-word headline masks,
  parallax orbs, self-drawing loop line, animated counters, tabbed product
  gallery with auto-advance (Framer Motion; respects `prefers-reduced-motion`)
- **SEO** — full Open Graph + Twitter cards (`/og-image.png` 1200×630),
  JSON-LD (SoftwareApplication / WebSite / Organization), `robots.txt`,
  `sitemap.xml`, web manifest, favicon set
- **Responsive** — mobile hamburger menu with morphing icon, single-column
  layouts under `sm`

## Structure

```
app/            layout (fonts, metadata, JSON-LD), page, /pricing, /contact, SEO routes
components/     Navbar, Hero, HeroMockup, Trusted, Loop, Showcase,
                Features, Stats, CTA, Footer, Reveal (motion helpers), Logo
lib/i18n.tsx    locale context + EN/VI/ZH dictionaries
lib/plans.ts    plan data fetched from the Markloop API + static fallback
public/image/   product marketing shots used by the Showcase gallery
```

`/pricing` renders the static plan data in `lib/plans.ts` — a snapshot of
the backend's `GET /billing/plans`. When plans change on the server,
update that file.

## Before deploying

Change the placeholder domain `https://markloop.app` (constant `SITE_URL`) in:

- `app/layout.tsx`
- `app/robots.ts`
- `app/sitemap.ts`
