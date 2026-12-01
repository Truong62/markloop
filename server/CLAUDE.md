# CLAUDE.md

Backend API for Markloop — a design-feedback/annotation tool (workspaces → projects → pins/comments on website prototypes).

## Stack

- **NestJS 11** + TypeScript 5.7, **Yarn 4** (node-modules linker), **Node 22** (see `.nvmrc`; Prisma 7 requires Node ≥ 20.19 — Node 20.11 will fail `yarn install`)
- **Prisma 7** + PostgreSQL (via `@prisma/adapter-pg`); client generated into `generated/prisma/` (gitignored — run `yarn prisma generate` after install/schema changes)
- **Zod 4** via `nestjs-zod` — global `ZodValidationPipe` in `main.ts`; env vars validated with Zod in `src/shared/config.ts` (app exits if `.env` missing)
- **AWS S3** for object storage (served via CloudFront, `S3_PUBLIC_URL`), **Resend** for email, JWT auth (access + refresh-token-in-httpOnly-cookie), Google OAuth, TOTP via `otpauth`

## Commands

```bash
yarn dev              # start with watch mode
yarn build            # nest build
yarn lint             # eslint --fix
yarn format           # prettier --write .
yarn test             # unit tests (jest, *.spec.ts under src/)
yarn test:e2e         # e2e tests
yarn prisma generate  # regenerate Prisma client
yarn prisma migrate dev --name <name>   # create + apply migration
yarn db:seed          # seed database (tsx prisma/seed.ts)
docker compose up -d  # local Postgres (5432); storage dùng AWS S3 thật (xem .env)
```

## After every change (required)

Always run these after generating/editing code — the Husky pre-commit hook also runs them, so commits fail otherwise:

```bash
yarn lint            # ESLint --fix
yarn format          # Prettier write
npx tsc -b --noEmit  # typecheck — must be clean
```

## Structure & conventions

- Feature modules in `src/<feature>/` (auth, workspace, project, pin, version, storage, apikey...). Each module follows the pattern: `*.module.ts`, `*.controller.ts`, `*.service.ts`, `*.repo.ts` (data access), `*.dto.ts` (Zod schemas via nestjs-zod), `*.model.ts`, `*.error.ts` (typed exceptions).
- Shared code in `src/shared/` — config, guards, decorators, helpers, base repository.
- Read env vars through `envConfig` from `src/shared/config.ts`, never `process.env` directly. New env vars: add to the Zod schema there **and** to `.env.example`.
- Prettier: single quotes, semi, printWidth 110, organize-imports plugin. Husky + lint-staged runs eslint+prettier on commit.
- DB changes go through Prisma migrations (`prisma/migrations/`), never raw schema edits in the DB.

## Code style

- **Minimal comments/docs.** No JSDoc blocks, no comment headers, no explaining what the code does. Comment only when the _why_ is non-obvious (workarounds, business rules, tricky edge cases). Self-explanatory code over documentation.
- **Naming is the documentation.** Descriptive, unabbreviated, standard English names: functions/methods are verb phrases (`createPin`, `revokeRefreshToken`, `findActiveMembers`), booleans read as predicates (`isExpired`, `hasAccess`, `canEdit`), variables are concrete nouns. No `data`, `temp`, `res2`, `handleStuff`.
- **SOLID:**
  - _Single responsibility_ — controllers only route + validate (DTO), services hold business logic, repos hold data access. Don't mix layers; a service method doing too many things gets split.
  - _Open/closed & Liskov_ — extend via new providers/strategies instead of branching on type flags inside existing code.
  - _Interface segregation_ — small focused DTOs/types per use case rather than one giant shape with optional everything.
  - _Dependency inversion_ — depend on injected NestJS providers, never instantiate dependencies with `new` inside business code.

## Git

- Default/working branch: `dev`. Feature branches like `feat/...`, `chore/...`, merged via PR.
- Commit style: conventional commits, e.g. `feat(pin): ...`, `chore: ...`.
