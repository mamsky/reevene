#!/usr/bin/env bash
# Container-facing migration entry point.
#
# scripts/migrate.mjs is the Node program, but it must run *inside* the app
# image: that is the only place where the bundled mysql2/drizzle-orm copy and
# the ./drizzle SQL files exist together. Running it on the host would need the
# full dev dependency tree and a DATABASE_URL that points at a published MySQL
# port, and production publishes none.
set -euo pipefail

cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  echo "migrate: .env is missing beside docker-compose.prod.yml" >&2
  echo "migrate: the app service reads DATABASE_URL from it, so there is nothing to connect to" >&2
  exit 1
fi

docker compose -f docker-compose.prod.yml run --rm --no-deps \
  -e NODE_ENV=production \
  app node scripts/migrate.mjs
