# Markloop — Client 

React SPA (Vite) for **Markloop**, a "Bring Your Own AI" platform for reviewing HTML prototypes.
Reviewers pin feedback directly onto prototype elements; the user's own AI (Claude, Cursor,
Gemini, …) reads that feedback and edits the HTML — no vendor lock-in.

The backend is a separate NestJS API at `../server`. Full product/feature/permission spec lives in
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) (Vietnamese).

## Core loop

1. Create a project — from a live URL, or by pasting/uploading raw HTML.
2. Open the review page (`/p/:slug`) — shows the prototype with pinning tools.
3. Reviewer switches to comment mode, clicks an element, pins feedback (text and/or image).
4. AI reads the feedback, edits the prototype source.
5. Feedback gets marked "applied"; the reviewer verifies or reopens it, closing the loop.

## Stack

- React + TypeScript, Vite (React Compiler enabled — don't add manual `useMemo`/`useCallback`)
- shadcn/ui (`radix-nova`) + Radix + Tailwind v4 (config-less), `lucide-react`, `sonner`
- `react-hook-form` + `zod` for forms
- `react-i18next` (`en`/`vi`)
- AWS AppSync Events over a plain WebSocket (`src/lib/realtime-client.ts`, no dependency) for realtime presence/pin sync
- Yarn 4 (use `yarn`, not `npm`)

## Getting started

```bash
yarn install
cp .env.example .env   # set VITE_API_URL to point at the running server
yarn dev                # runs the app (5173) and admin (5174) dev servers together
```

Requires the `server` (NestJS API) running — see `../server/README.md`.

## Scripts

```bash
yarn dev            # app + admin dev servers
yarn dev:app         # app only (5173)
yarn dev:admin       # admin only (5174)
yarn build           # typecheck + build app
yarn lint            # eslint --fix
yarn format          # prettier --write
npx tsc -b --noEmit  # typecheck only
```

There is no test runner — typecheck + running the app is how changes are verified. Husky runs
lint/format on commit.

## Project layout

- `main.tsx` → `ThemeProvider` → `AuthProvider` → `RouterProvider`. `routes.ts`: `/p/:slug` is the
  public, shell-less prototype review page (no auth required); `/login`/`/signup` under
  `AuthRoute`; everything else under `ProtectedRoute` → `AppShell`.
- `src/services/*` — thin typed wrappers over the API, one per domain, mirroring backend DTOs.
- `src/pages/public-preview/` — the core review feature: the prototype loads in an iframe, and a
  server-side bridge talks to the client via `postMessage` for hover/pick/pin/mode.
- `src/lib/pin-lifecycle.ts` — pin status machine (`OPEN → IN_PROGRESS → APPLIED → VERIFIED`,
  - `REOPENED`), mirrors the server's `pin.service`.
- `src/lib/bundle-html.ts` — splits uploaded HTML from CSS/SCSS, compiles SCSS in-browser.
- `src/i18n/` — `en`/`vi` locale strings, persisted to `localStorage`.

See [`CLAUDE.md`](CLAUDE.md) for more detailed conventions.
