FROM node:22-alpine AS base
RUN corepack enable

# ---- Install dependencies ----
FROM base AS deps
WORKDIR /app
COPY package.json yarn.lock .yarnrc.yml ./
RUN yarn install --immutable

# ---- Build Stage ----
FROM deps AS builder
WORKDIR /app

# Generate Prisma client
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npx prisma generate

# Build NestJS application
COPY . .
RUN NODE_OPTIONS=--max-old-space-size=4096 yarn build

# ---- Production dependencies ----
FROM base AS prod-deps
WORKDIR /app
ENV NODE_ENV=production
COPY package.json yarn.lock .yarnrc.yml ./
RUN yarn workspaces focus --production && yarn cache clean

FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production

COPY --from=public.ecr.aws/awsguru/aws-lambda-adapter:0.9.1 /lambda-adapter /opt/extensions/lambda-adapter
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package.json ./

USER node
EXPOSE 3000
CMD ["node", "dist/src/main"]
