# syntax=docker/dockerfile:1

# Four stages: deps (lockfile-exact install), builder (compile), runner (runtime).
#
# The builder runs Next's *compile* build mode rather than a full build. A full
# `next build` prerenders the public pages, and every one of them queries MySQL
# through `getSiteSettings()`, so it needs a live database. Baking database
# credentials into the image build to satisfy that would put a secret in a layer.
# Compile mode only bundles, never executes application modules, so it needs no
# environment at all. The trade-off is that every route is dynamic at runtime;
# `revalidate` values still apply once the server is running.

FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat
WORKDIR /app

# ---------------------------------------------------------------- dependencies
FROM base AS deps
COPY package.json package-lock.json ./
# npm resolves sharp's optional platform packages from the lockfile, so the
# musl build (@img/sharp-linuxmusl-x64) lands here without extra flags.
RUN npm ci

# --------------------------------------------------------------------- builder
FROM base AS builder
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# No DATABASE_URL, no BETTER_AUTH_SECRET, no encryption key: compile mode does
# not need them, and passing them would persist in the image history.
RUN npm run build -- --experimental-build-mode compile

# The migrator is bundled into a single file because the runner only ships
# `.next/standalone/node_modules`, which holds the packages Next traced for the
# server. `mysql2`, `drizzle-orm` and `dotenv` are webpack-inlined into the
# server chunks, so they are not resolvable as packages at runtime and a plain
# `node scripts/migrate.mjs` would fail with ERR_MODULE_NOT_FOUND.
#
# The bundle keeps the original path so the container-facing command stays
# `node scripts/migrate.mjs`.
RUN mkdir -p /app/scripts \
 && npx esbuild scripts/migrate.mjs \
      --bundle --platform=node --format=esm --target=node22 \
      --banner:js="import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" \
      --outfile=/tmp/migrate.mjs \
 && mv /tmp/migrate.mjs /app/scripts/migrate.mjs

# ---------------------------------------------------------------------- runner
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1

RUN addgroup -g 1001 -S nodejs \
 && adduser -S nextjs -u 1001

# The standalone server does not include these, so both are required or the site
# renders unstyled and client chunks 404.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# `public/` is also absent from `.next/standalone` — Next copies it next to
# `server.js` only during a full build, and this image is built in compile mode.
# Without this line `public-header.tsx`'s `/logo.png` fallback (used whenever
# `siteSettings.logoKey` is empty, which the seed leaves it) returns 404 and the
# storefront header renders a broken image.
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# The migration entry point runs inside this image, so the SQL it reads and the
# bundled migrator must be present. `.next/standalone` contains neither.
COPY --from=builder --chown=nextjs:nodejs /app/drizzle ./drizzle
COPY --from=builder --chown=nextjs:nodejs /app/scripts/migrate.mjs ./scripts/migrate.mjs

# Uploaded media lives outside the image so a redeploy cannot discard it.
RUN mkdir -p /data/media && chown -R nextjs:nodejs /data

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
