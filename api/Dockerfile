# Demo backend: a stock Medusa application, built once and started by
# docker/start.sh. For local demos only.

FROM node:22.24.0-bookworm-slim AS base
# No usage analytics from a demo stack
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 MEDUSA_DISABLE_TELEMETRY=true
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

FROM base AS build
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM base
RUN pnpm install --frozen-lockfile --prod
COPY docker ./docker
COPY --from=build /app/.medusa/server ./.medusa/server
# The build only compiles code, so the seed images are copied next to it
COPY seed ./.medusa/server/seed

# Medusa runs from its build output and resolves packages from /app/node_modules
WORKDIR /app/.medusa/server
ENV PATH=/app/node_modules/.bin:$PATH

EXPOSE 9000
CMD ["/app/docker/start.sh"]
