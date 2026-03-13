# syntax=docker/dockerfile:1
FROM node:24-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@10.29.3 --activate

# ------- Dependencies (cached until package.json/lockfile change) -------
FROM base AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile && npm rebuild better-sqlite3

# ------- Build -------
FROM deps AS builder
WORKDIR /app
COPY . .
RUN mkdir -p data && pnpm db:push && pnpm db:seed
RUN --mount=type=cache,target=/app/.next/cache pnpm build
RUN find node_modules/.pnpm -path "*/better-sqlite3/build/Release/better_sqlite3.node" | head -1 | while read src; do \
      target_dir=$(find .next/standalone/node_modules/.pnpm -path "*/better-sqlite3" -type d | head -1)/build/Release; \
      mkdir -p "$target_dir" && cp "$src" "$target_dir/"; \
    done

# ------- Debug: docker build --target debug -t ptr-debug .
FROM builder AS debug
ENTRYPOINT ["pnpm", "exec", "tsx"]

# ------- Production -------
FROM node:24-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV HOSTNAME="0.0.0.0"
ENV PORT=3000
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/config ./config
COPY --from=builder /app/data/portfolio.db ./data-template/portfolio.db
COPY docker-entrypoint.sh ./
RUN mkdir -p data && chown -R nextjs:nodejs data data-template
USER nextjs
EXPOSE 3000
ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["node", "server.js"]
