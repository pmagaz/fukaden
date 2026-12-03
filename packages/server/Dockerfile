# Match server (packages/server). Build from the repository root, which holds the workspace:
#   docker build -f packages/server/Dockerfile -t card-game-server .
# Configuration comes from the environment at run time (see .env.example); no secret is baked in.
ARG NODE_VERSION=22.12.0

# Toolchain shared by every build stage: Node and the pnpm version pinned in package.json.
FROM node:${NODE_VERSION}-alpine AS base
ARG PNPM_VERSION=12.23.0
WORKDIR /usr/src/app
RUN npm install -g pnpm@${PNPM_VERSION} && npm cache clean --force
COPY package.json ./package.json

# Dependency layer: only the lockfile and the package manifests, so it changes only when a
# dependency does and a source-only commit starts from this cached layer. Production install of
# the server and the workspace packages it runs (engine, card data, protocol).
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/engine/package.json ./packages/engine/package.json
COPY packages/cards/package.json ./packages/cards/package.json
COPY packages/protocol/package.json ./packages/protocol/package.json
COPY packages/server/package.json ./packages/server/package.json
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --store-dir /pnpm/store \
    --filter @card-game/server...

# Workspace sources. The engine runs from TypeScript sources (Node strips the types), as in
# development; tests are left out.
FROM deps AS builder
COPY packages/engine/src ./packages/engine/src
COPY packages/cards ./packages/cards
COPY packages/protocol/src ./packages/protocol/src
COPY packages/server/src ./packages/server/src
RUN find packages -name '*.test.ts' -delete

# Final stage
FROM node:${NODE_VERSION}-alpine

# tini forwards SIGTERM so the server shuts down cleanly; UTC like the other services.
RUN apk --no-cache add tini tzdata \
    && cp /usr/share/zoneinfo/UTC /etc/localtime \
    && echo UTC > /etc/timezone

ENV APP_USER=dev
ENV NODE_ENV=production

# Create a non-root user with a fixed numeric id (Kubernetes runAsNonRoot checks the number)
ARG APP_UID=10001
RUN addgroup -S -g ${APP_UID} ${APP_USER} && adduser -S -u ${APP_UID} -G ${APP_USER} ${APP_USER}

WORKDIR /app

# Copy the installed workspace (node_modules + the four packages)
COPY --from=builder --chown=${APP_USER}:${APP_USER} /usr/src/app /app

USER ${APP_UID}:${APP_UID}

WORKDIR /app/packages/server

# Defaults that suit a container; everything else (DB_*, REDIS_*) must be passed at run time.
ENV SERVER_HOST=0.0.0.0
ENV SERVER_PORT=2567

EXPOSE 2567

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "--experimental-strip-types", "--no-warnings=ExperimentalWarning", "src/main.ts"]
