# Markloop

Markloop is a review platform for HTML prototypes built around "Bring Your Own AI". Reviewers pin feedback directly on elements of a prototype, and the user's own AI agent (Claude, Cursor and other MCP clients) picks that feedback up, fixes the source and publishes a new version for review.

This repository is an archive of the project, which was built by a small team. It holds the final code as a single snapshot.

## Architecture

Target AWS architecture: serverless, scales to zero, about $0.5 to $1 per month when idle (design estimate).

![Markloop on AWS](infra/aws-serverless-architecture.png)

- Landing, app and admin are static builds on S3 behind CloudFront.
- The NestJS API runs on Lambda (container image, Lambda Web Adapter, response streaming) behind CloudFront.
- Realtime moves from Socket.IO to AWS AppSync Events.
- Aurora PostgreSQL express configuration with auto pause, outside a VPC, so there is no NAT Gateway.
- EventBridge Scheduler replaces in-process cron jobs.

Full design: [`infra/aws-serverless-design.md`](infra/aws-serverless-design.md). Editable diagram: [`infra/aws-serverless-architecture.drawio`](infra/aws-serverless-architecture.drawio).

## How it works

1. A reviewer opens a prototype and pins a comment on any element.
2. Everyone watching the project sees the pin in real time.
3. The user's AI agent reads open pins through the REST API, an API key or the MCP server (`watch_feedback` waits for new feedback).
4. The agent fixes the source and publishes a new version (`publish_chunked`).
5. Reviewers verify the fix. Pins move `OPEN → IN_PROGRESS → APPLIED → VERIFIED` (or `REOPENED`), versions move `DRAFT → REVIEW → APPROVED` with rollback.

## Repository layout

| Folder | What it is | Stack |
| --- | --- | --- |
| `server/` | API, MCP server, realtime gateway | NestJS 11, Prisma 7, PostgreSQL 16, Socket.IO, MCP (Streamable HTTP) |
| `client/` | Web app and admin (two builds from one codebase) | React 19, Vite |
| `landing/` | Marketing site | Next.js 16 |
| `infra/` | AWS serverless design and architecture diagram | AWS CDK plan, draw.io |

Other pieces: JWT with refresh cookie, Google OAuth, TOTP two-factor auth, S3 + CloudFront for uploads, Resend for email, Lemon Squeezy for billing (Stripe in test mode).

## Run locally

```sh
cd server && docker compose up -d && yarn install && yarn prisma migrate deploy && yarn dev
cd client && yarn install && yarn dev
cd landing && yarn install && yarn dev
```

Each app reads its own `.env`; see `server/.env.example` and `client/.env.example`.
