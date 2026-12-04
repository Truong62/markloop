# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## After every change (required)

Always run these after generating/editing code — the Husky pre-commit hook also runs them, so commits fail otherwise:

```bash
yarn lint            # ESLint --fix
yarn format          # Prettier write
npx tsc -b --noEmit  # typecheck — must be clean
```

The only automated test is `yarn test` (Node's built-in runner, needs Node >= 22.18) for `src/lib/realtime-client.ts`; everything else is verified by typecheck + running the app.

## What this is

Markloop is a "Bring Your Own AI" platform for reviewing HTML prototypes: reviewers pin feedback onto prototype elements, and the user's own AI edits the HTML. This repo is the **client** (React SPA + Vite); the backend is a separate NestJS server at `../server` (`sarus.server` in code). Full product/feature/permission spec: `docs/ARCHITECTURE.md`.

**Inline code comments are in English. `docs/ARCHITECTURE.md` is still in Vietnamese.**

Tooling: **Yarn 4** (use `yarn`, not `npm`). `yarn dev` runs Vite. Requires `VITE_API_URL` → the NestJS API (see `.env.example`).

## Architecture

- **Entry/routes**: `main.tsx` → `ThemeProvider` → `AuthProvider` → `RouterProvider`. `routes.ts`: `/p/:slug` is `PublicPreview` (shell-less, no auth — guests use it); `/login`+`/signup` under `AuthRoute`; the rest under `ProtectedRoute` → `AppShell`.
- **API/auth** (`axios.ts`): access token is **in-memory only** (`tokenStore`), refresh token is an httpOnly cookie. A response interceptor catches 401, refreshes once (deduped), and retries. `useAuth()` (`auth-context.tsx`) exposes session state.
- **Services** (`src/services/*`): thin typed wrappers over `api`, one per domain. Types mirror backend DTOs — keep in sync when payloads change.
- **Prototype review** (`src/pages/public-preview.tsx`, the core feature): backend serves the prototype same-origin at `/projects/:id/prototype`, loaded in an iframe. A server-side bridge (`sarus.server/.../prototype-bridge.ts`) talks to the client via `postMessage` (hover/pick/cursor/scroll in; mode/pins/highlight out). Modes: view/edit/comment.
- **Pin lifecycle** (`src/lib/pin-lifecycle.ts`): `OPEN→IN_PROGRESS→APPLIED→VERIFIED` (+`REOPENED`). `NEXT_ACTIONS`/`canDoStatus` **mirror the server's `pin.service`** — keep consistent.
- **Realtime** (`src/hooks/useRealtime.ts`): AWS AppSync Events over a plain WebSocket (`src/lib/realtime-client.ts`, token from `POST /realtime/token` via `services/realtimeService.ts`). Per project: a server-published channel for live pin/comment sync via handlers, and a peers channel where browsers publish presence pings, cursors and typing themselves. Channel names and event types in `services/realtimeEvents.ts`.
- **Bundle handling** (`src/lib/bundle-html.ts`): splits uploaded HTML from CSS/SCSS, compiles SCSS in-browser (dart-sass), stores CSS separately.
- **i18n** (`src/i18n/`): `react-i18next`, `en`/`vi`, persisted to `localStorage` (`sarus-lang`). Use `useTranslation()`; don't hardcode strings.

## Conventions

- `@/` → `src/`.
- UI: shadcn/ui (`radix-nova`) in `components/ui/`, Radix + Tailwind v4 (config-less), `lucide-react` icons, `sonner` toasts. Compose these; avoid editing the vendored components.
- **React Compiler is on** — don't add manual `useMemo`/`useCallback` for optimization.
- Forms: `react-hook-form` + `zod`. Prettier auto-organizes imports and Tailwind classes.
