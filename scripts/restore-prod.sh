#!/usr/bin/env bash
# Real recovery: put a backup back into the live stack.
#
# The app is stopped first so no request can write to a half-loaded database,
# and --yes is mandatory because every step here is destructive.
set -euo pipefail

cd "$(dirname "$0")/.."

REEVEE_DIR="${REEVEE_DIR:-$(pwd)}"
COMPOSE_FILE="${COMPOSE_FILE:-$REEVEE_DIR/docker-compose.prod.yml}"
COMPOSE_CMD="${COMPOSE_CMD:-docker compose -f $COMPOSE_FILE}"
MYSQL_SERVICE="${MYSQL_SERVICE:-mysql}"
MYSQL_DATABASE="${MYSQL_DATABASE:-reevene}"
MEDIA_VOLUME="${MEDIA_VOLUME:-reevee_media_data}"

log() { printf 'restore-prod: %s\n' "$*"; }
die() { printf 'restore-prod: %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'USAGE'
usage: bash scripts/restore-prod.sh <backup-dir> --yes

  <backup-dir>  a directory written by scripts/backup.sh

  --yes         required; this replaces the live database and media volume
USAGE
}

CONFIRMED=0
BACKUP_DIR=""
for arg in "$@"; do
  case "$arg" in
    --yes) CONFIRMED=1 ;;
    -h|--help) usage; exit 0 ;;
    -*) usage >&2; die "unknown option $arg" ;;
    *)
      if [ -n "$BACKUP_DIR" ]; then die "give exactly one backup directory"; fi
      BACKUP_DIR="$arg"
      ;;
  esac
done

if [ -z "$BACKUP_DIR" ]; then usage >&2; exit 1; fi
if [ "$CONFIRMED" -ne 1 ]; then die "refusing to touch the live stack without --yes"; fi

[ -d "$BACKUP_DIR" ] || die "no such directory: $BACKUP_DIR"
DUMP="$BACKUP_DIR/db.sql.gz"
MEDIA="$BACKUP_DIR/media.tar.gz"
[ -s "$DUMP" ] || die "missing or empty $DUMP"
[ -s "$MEDIA" ] || die "missing or empty $MEDIA"
gunzip -t "$DUMP" || die "$DUMP failed its integrity check; refusing to load a corrupt dump"

mysql_exec() {
  $COMPOSE_CMD exec -T "$MYSQL_SERVICE" sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec "$@"' _ "$@"
}

log "stopping app"
$COMPOSE_CMD stop app || die "could not stop the app container"

log "recreating $MYSQL_DATABASE"
mysql_exec mysql -u root -e \
  "DROP DATABASE IF EXISTS \`$MYSQL_DATABASE\`; CREATE DATABASE \`$MYSQL_DATABASE\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci" \
  || die "could not recreate $MYSQL_DATABASE"

log "loading $DUMP"
if ! gunzip -c "$DUMP" | mysql_exec mysql -u root "$MYSQL_DATABASE"; then
  die "loading the dump failed; the app is still stopped, fix the dump before starting it"
fi

log "restoring media volume $MEDIA_VOLUME"
MSYS_NO_PATHCONV=1 docker run --rm \
  -v "$MEDIA_VOLUME:/data" \
  -v "$BACKUP_DIR:/backup:ro" \
  alpine sh -c 'find /data -mindepth 1 -delete; tar xzf /backup/media.tar.gz -C /data' \
  || die "could not restore the media volume"

# The dump is a full schema snapshot, so this is a redundant safety net rather
# than a required step. A failure here must not leave the site down after an
# otherwise successful restore, so it warns and lets the health check decide.
log "applying migrations (already present in the dump, so this should be a no-op)"
if ! bash scripts/migrate.sh; then
  log "WARNING: migrations could not run; the dump already carries the schema, so continuing to the health check"
fi

log "starting app"
$COMPOSE_CMD start app || die "could not start the app container"

log "waiting for health"
healthy=0
for _ in $(seq 1 60); do
  if $COMPOSE_CMD exec -T app node -e \
    "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" \
    >/dev/null 2>&1; then
    healthy=1
    break
  fi
  sleep 1
done

if [ "$healthy" -ne 1 ]; then
  echo "restore-prod: health check failed after the restore" >&2
  echo "restore-prod: last 100 log lines:" >&2
  $COMPOSE_CMD logs --tail=100 app >&2
  exit 1
fi

log "restored $BACKUP_DIR and the app is healthy"
