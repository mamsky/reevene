#!/usr/bin/env bash
# Load a backup into a scratch database so an operator can inspect it.
#
# The live database is never the target: the script refuses to point at
# MYSQL_DATABASE at all. Real recovery is scripts/restore-prod.sh, which is the
# only script permitted to stop the app.
set -euo pipefail

REEVEE_DIR="${REEVEE_DIR:-$(cd "$(dirname "$0")/.." && pwd)}"
COMPOSE_FILE="${COMPOSE_FILE:-$REEVEE_DIR/docker-compose.prod.yml}"
COMPOSE_CMD="${COMPOSE_CMD:-docker compose -f $COMPOSE_FILE}"
MYSQL_SERVICE="${MYSQL_SERVICE:-mysql}"
MYSQL_DATABASE="${MYSQL_DATABASE:-reevene}"
RESTORE_DATABASE="${RESTORE_DATABASE:-reevee_restore_verify}"

log() { printf 'restore: %s\n' "$*"; }
die() { printf 'restore: %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'USAGE'
usage: bash scripts/restore.sh <backup-dir> --yes

  <backup-dir>  a directory written by scripts/backup.sh

  --yes         required; restoring replaces the target database

environment:
  RESTORE_DATABASE  scratch database to load into
                    (default reevene_restore_verify)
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
if [ "$CONFIRMED" -ne 1 ]; then die "refusing to restore without --yes"; fi

[ -d "$BACKUP_DIR" ] || die "no such directory: $BACKUP_DIR"
DUMP="$BACKUP_DIR/db.sql.gz"
MANIFEST="$BACKUP_DIR/manifest.txt"
MEDIA="$BACKUP_DIR/media.tar.gz"
[ -s "$DUMP" ] || die "missing or empty $DUMP"
[ -s "$MANIFEST" ] || die "missing or empty $MANIFEST"
[ -s "$MEDIA" ] || die "missing or empty $MEDIA"

if [ "$RESTORE_DATABASE" = "$MYSQL_DATABASE" ]; then
  die "RESTORE_DATABASE is the live database ($MYSQL_DATABASE); use scripts/restore-prod.sh for a real recovery"
fi

gunzip -t "$DUMP" || die "$DUMP failed its integrity check; not loading a corrupt dump"

# The password is read from the mysql container's own environment, so it never
# reaches the host process list or this script's argv.
mysql_exec() {
  $COMPOSE_CMD exec -T "$MYSQL_SERVICE" sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec "$@"' _ "$@"
}

manifest_value() { sed -n "s/^$1=//p" "$MANIFEST" | head -1; }

log "loading $DUMP into $RESTORE_DATABASE"
mysql_exec mysql -u root -e \
  "DROP DATABASE IF EXISTS \`$RESTORE_DATABASE\`; CREATE DATABASE \`$RESTORE_DATABASE\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci" \
  || die "could not recreate $RESTORE_DATABASE"

if ! gunzip -c "$DUMP" | mysql_exec mysql -u root "$RESTORE_DATABASE"; then
  die "loading the dump into $RESTORE_DATABASE failed"
fi

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
tar xzf "$MEDIA" -C "$WORK" || die "$MEDIA could not be extracted"
MEDIA_FILES="$(find "$WORK" -type f | wc -l | tr -d ' ')"

status=0
log "row counts"
for key in products productImages user siteSettings pages; do
  actual="$(mysql_exec mysql -u root -N -B -e "SELECT COUNT(*) FROM \`$key\`" "$RESTORE_DATABASE" | tr -d '\r')"
  expected="$(manifest_value "$key")"
  printf 'restore:   %-14s %s (manifest %s)\n' "$key" "$actual" "$expected"
  if [ "$actual" != "$expected" ]; then status=1; fi
done
printf 'restore:   %-14s %s (manifest %s)\n' media_files "$MEDIA_FILES" "$(manifest_value media_files)"
if [ "$MEDIA_FILES" != "$(manifest_value media_files)" ]; then status=1; fi

if [ "$status" -ne 0 ]; then die "restored row counts do not match the manifest"; fi
log "loaded into $RESTORE_DATABASE; the live database was not touched"
