# Markloop — Server

NestJS API for **Markloop**, a "Bring Your Own AI" platform for reviewing HTML prototypes.
Reviewers pin feedback onto elements of a hosted prototype; the user's own AI (Claude, Cursor,
Gemini, …) — via HTTP API, an API key, or MCP — reads that feedback and edits the prototype's
source. Data model: workspaces → projects → pins/comments on website prototypes.

The client is a separate React SPA at `../client`.

## Core loop

1. A project is created — from a live URL, or by pasting/uploading raw HTML (CSS/SCSS stored and
   compiled separately).
2. The prototype is served same-origin at `/projects/:id/prototype` and reviewed publicly at a
   `slug`.
3. Reviewers pin feedback onto elements (selector + position + context, optional image).
4. AI reads feedback (HTTP, API key, or MCP), edits the source, and versions the change
   (DRAFT → REVIEW → APPROVED, atomic promotion to live).
5. The pin is marked applied; the reviewer verifies or reopens it.

Pin lifecycle: `OPEN → IN_PROGRESS → APPLIED → VERIFIED` (+ `REOPENED`), transitions validated
server-side.

## Stack

- NestJS 11 + TypeScript 5.7, Node 22 (`.nvmrc`; Prisma 7 needs Node ≥ 20.19)
- Prisma 7 + PostgreSQL (via `@prisma/adapter-pg`)
- Zod 4 (`nestjs-zod`) for request validation and env var validation
- JWT auth (access token + refresh token in an httpOnly cookie), Google OAuth, TOTP 2FA
- AWS S3 (served via CloudFront) for storage, Resend for email
- Socket.IO for realtime pin/presence sync
- MCP server so AI tools can read/act on feedback directly
- Yarn 4 (node-modules linker)

## Getting started

```bash
yarn install
cp .env.example .env      # fill in DB, JWT secrets, S3, etc.
docker compose up -d      # local Postgres on 5432
yarn prisma generate
yarn prisma migrate dev
yarn db:seed               # optional
yarn dev                   # watch mode, http://localhost:3000
```

Requires the `client` app running against this API — see `../client/README.md`.

## Scripts

```bash
yarn dev              # start with watch mode
yarn build            # nest build
yarn start:prod        # run built output
yarn lint             # eslint --fix
yarn format           # prettier --write .
yarn test              # unit tests (jest, *.spec.ts under src/)
yarn test:e2e          # e2e tests
yarn prisma generate   # regenerate Prisma client (generated/prisma/, gitignored)
yarn prisma migrate dev --name <name>   # create + apply a migration
yarn db:seed            # seed database
npx tsc -b --noEmit     # typecheck only
```

Husky + lint-staged runs eslint/prettier on commit; `yarn lint && yarn format && npx tsc -b --noEmit`
must be clean.

## Project layout

- Feature modules in `src/<feature>/` (`auth`, `workspace`, `project`, `pin`, `version`, `storage`,
  `apikey`, `mcp`, `realtime`, `billing`, …). Each follows: `*.module.ts`, `*.controller.ts`,
  `*.service.ts`, `*.repo.ts` (data access), `*.dto.ts` (Zod schemas), `*.model.ts`, `*.error.ts`.
- `src/shared/` — config (`envConfig`), guards, decorators, helpers, base repository.
- `prisma/` — schema and migrations; DB changes go through migrations, not manual edits.
- Env vars are read through `envConfig`, never `process.env` directly; new vars go in the Zod
  schema in `src/shared/config.ts` and in `.env.example`.

See [`CLAUDE.md`](CLAUDE.md) for detailed conventions (naming, SOLID layering, commit style).
