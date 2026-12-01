#!/usr/bin/env bash
# Re-point the stack at a previously built image tag.
#
# Rollback does not rebuild and does not touch the database: migrations are
# forward-only, so the previous release is expected to run against the current
# schema. If a release shipped an incompatible schema change, restore from a
# backup instead (scripts/restore-prod.sh).
set -euo pipefail

cd "$(dirname "$0")/.."

if [ -f docker-compose.vps.yml ]; then
  export COMPOSE_FILE="docker-compose.prod.yml:docker-compose.vps.yml"
fi

if [ "$#" -ne 1 ]; then
  echo "usage: $0 <image-tag>" >&2
  echo "available tags:" >&2
  docker image ls --format '{{.Repository}}:{{.Tag}}' | grep '^reevee:' | grep -v ':latest$' >&2 || true
  exit 1
fi

TAG="$1"

if ! docker image inspect "reevee:$TAG" >/dev/null 2>&1; then
  echo "rollback: image reevee:$TAG not found locally" >&2
  exit 1
fi

export IMAGE_TAG="$TAG"
echo "rollback: switching to reevee:$TAG"

docker compose up -d

echo "rollback: waiting for health"
healthy=0
for _ in $(seq 1 60); do
  if docker compose exec -T app node -e \
    "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" \
    >/dev/null 2>&1; then
    healthy=1
    break
  fi
  sleep 1
done

if [ "$healthy" -ne 1 ]; then
  echo "rollback: reevee:$TAG did not become healthy" >&2
  docker compose logs --tail=100 app >&2
  exit 1
fi

echo "rollback: reevee:$TAG is live"
