#!/usr/bin/env bash
# Deploy the current commit.
#
# Order matters: build first, migrate second, start third. Migrating after the
# new container is already serving would let a request hit a schema the running
# code does not expect; migrating before the build succeeds would leave the
# database ahead of a release that never shipped.
set -euo pipefail

cd "$(dirname "$0")/.."

if [ -n "$(git status --porcelain)" ]; then
  echo "deploy: working tree is dirty, commit or stash first" >&2
  git status --short >&2
  exit 1
fi

if [ ! -f .env ]; then
  echo "deploy: .env is missing beside docker-compose.prod.yml" >&2
  echo "deploy: build it from the template in docs/ENV-PRODUCTION.md; the app and the migrator both read it" >&2
  exit 1
fi

TAG=$(git rev-parse --short HEAD)
export IMAGE_TAG="$TAG"
echo "deploy: building reevee:$TAG"

docker compose -f docker-compose.prod.yml build

echo "deploy: applying migrations"
bash scripts/migrate.sh

echo "deploy: starting reevee:$TAG"
docker compose -f docker-compose.prod.yml up -d --remove-orphans

# The app container is not published on the host, so the probe runs inside it.
# 60 attempts over ~60s covers the Next.js boot plus the first MySQL handshake.
echo "deploy: waiting for health"
healthy=0
for _ in $(seq 1 60); do
  if docker compose -f docker-compose.prod.yml exec -T app node -e \
    "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" \
    >/dev/null 2>&1; then
    healthy=1
    break
  fi
  sleep 1
done

if [ "$healthy" -ne 1 ]; then
  echo "deploy: health check failed for reevee:$TAG" >&2
  echo "deploy: last 100 log lines:" >&2
  docker compose -f docker-compose.prod.yml logs --tail=100 app >&2
  # Deliberately no automatic rollback: a bad release is a decision for a
  # human, and scripts/rollback.sh exists for exactly that.
  exit 1
fi

echo "deploy: reevee:$TAG is live"
