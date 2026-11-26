#!/usr/bin/env bash
set -euo pipefail

CONF="${REEVEE_BACKUP_CONF:-/etc/reevee/backup.env}"
if [ -f "$CONF" ]; then
  # shellcheck disable=SC1090
  . "$CONF"
fi

REEVEE_DIR="${REEVEE_DIR:-/opt/reevee}"
COMPOSE_FILE="${COMPOSE_FILE:-$REEVEE_DIR/docker-compose.prod.yml}"
COMPOSE_CMD="${COMPOSE_CMD:-docker compose -f $COMPOSE_FILE}"
MYSQL_SERVICE="${MYSQL_SERVICE:-mysql}"
MYSQL_DATABASE="${MYSQL_DATABASE:-reevene}"
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/reevee}"
MEDIA_VOLUME="${MEDIA_VOLUME:-reevee_media_data}"
LOCK_FILE="${LOCK_FILE:-/var/lock/reevee-backup.lock}"
KEEP_DAILY="${KEEP_DAILY:-7}"
KEEP_WEEKLY="${KEEP_WEEKLY:-4}"
KEEP_MONTHLY="${KEEP_MONTHLY:-12}"
RCLONE_REMOTE="${RCLONE_REMOTE:-}"

log() { printf 'backup: %s\n' "$*"; }
die() { printf 'backup: %s\n' "$*" >&2; exit 1; }

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DEST="$BACKUP_ROOT/$STAMP"
WORK="$DEST.tmp"
LOCK_DIR="$LOCK_FILE.d"

# The lock is taken before anything is created so two simultaneous cron runs
# cannot interleave writes. flock is the documented tool but is absent on Git
# Bash for Windows, so mkdir is the fallback: it fails when the directory
# already exists, which gives the same mutual exclusion.
USING_LOCK_DIR=0
acquire_lock() {
  if ! mkdir -p "$(dirname "$LOCK_FILE")" 2>/dev/null; then
    die "cannot create the lock directory $(dirname "$LOCK_FILE"); run as root or point LOCK_FILE somewhere writable"
  fi
  if command -v flock >/dev/null 2>&1; then
    exec 9>"$LOCK_FILE"
    flock -n 9 || die "another backup is already running (lock $LOCK_FILE)"
  else
    mkdir "$LOCK_DIR" 2>/dev/null || die "another backup is already running (lock $LOCK_DIR)"
    USING_LOCK_DIR=1
  fi
}

SUCCESS=0
cleanup() {
  if [ "$SUCCESS" -ne 1 ]; then
    rm -rf "$WORK"
  fi
  if [ "$USING_LOCK_DIR" -eq 1 ]; then
    rmdir "$LOCK_DIR" 2>/dev/null || true
  fi
}
trap cleanup EXIT

acquire_lock
mkdir -p "$BACKUP_ROOT"

if [ -e "$DEST" ]; then die "a backup for $STAMP already exists; refusing to overwrite"; fi
if [ -e "$WORK" ]; then die "$WORK already exists; a previous run may have died"; fi

log "starting $STAMP into $DEST"
mkdir -p "$WORK"

# The password is read from the mysql container's own environment, so it never
# reaches the host process list, the host shell history or this script's argv.
# MYSQL_PWD keeps it out of the client's argv inside the container too.
mysql_exec() {
  $COMPOSE_CMD exec -T "$MYSQL_SERVICE" sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec "$@"' _ "$@"
}

log "dumping database"
mysql_exec mysqldump -u root \
  --single-transaction --quick --routines --events --no-tablespaces \
  --default-character-set=utf8mb4 "$MYSQL_DATABASE" > "$WORK/db.sql.tmp"

[ -s "$WORK/db.sql.tmp" ] || die "mysqldump produced an empty file"
mv "$WORK/db.sql.tmp" "$WORK/db.sql"

log "archiving media volume $MEDIA_VOLUME"
MSYS_NO_PATHCONV=1 docker run --rm \
  -v "$MEDIA_VOLUME:/data:ro" \
  -v "$WORK:/backup" \
  alpine tar czf /backup/media.tar.gz -C /data .
[ -s "$WORK/media.tar.gz" ] || die "media archive is empty"

log "writing manifest"
MYSQL_VERSION="$(mysql_exec mysql -u root -N -B -e 'SELECT VERSION()' | tr -d '\r')"
GIT_SHA="$(git -C "$REEVEE_DIR" rev-parse HEAD 2>/dev/null || echo unknown)"
count_rows() {
  mysql_exec mysql -u root -N -B -e "SELECT COUNT(*) FROM \`$1\`" "$MYSQL_DATABASE" | tr -d '\r'
}
MEDIA_FILES="$(MSYS_NO_PATHCONV=1 docker run --rm -v "$MEDIA_VOLUME:/data:ro" alpine \
  sh -c 'find /data -type f | wc -l' | tr -d '\r ')"
{
  printf 'stamp=%s\n' "$STAMP"
  printf 'git_sha=%s\n' "$GIT_SHA"
  printf 'mysql_version=%s\n' "$MYSQL_VERSION"
  printf 'database=%s\n' "$MYSQL_DATABASE"
  printf 'products=%s\n' "$(count_rows products)"
  printf 'productImages=%s\n' "$(count_rows productImages)"
  printf 'user=%s\n' "$(count_rows user)"
  printf 'siteSettings=%s\n' "$(count_rows siteSettings)"
  printf 'pages=%s\n' "$(count_rows pages)"
  printf 'media_files=%s\n' "$MEDIA_FILES"
} > "$WORK/manifest.txt"

log "compressing dump"
gzip -9 "$WORK/db.sql"
[ -s "$WORK/db.sql.gz" ] || die "compressed dump is missing"
gunzip -t "$WORK/db.sql.gz" || die "compressed dump failed its integrity check"

# The tree is renamed into place only once every artefact exists and verifies,
# so a crashed run can never leave a directory that looks like a usable backup.
mv "$WORK" "$DEST"
SUCCESS=1
log "backup complete: $DEST"

rotate() {
  local dirs keep sundays mondays name d
  dirs="$(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -name '20*T*Z' -printf '%f\n' | sort)"
  [ -n "$dirs" ] || return 0
  keep="$(printf '%s\n' "$dirs" | tail -n "$KEEP_DAILY")"
  sundays="$(printf '%s\n' "$dirs" | while read -r name; do
    d="${name:0:8}"
    if [ "$(date -d "$d" +%u 2>/dev/null)" = "7" ]; then printf '%s\n' "$name"; fi
  done | tail -n "$KEEP_WEEKLY")"
  mondays="$(printf '%s\n' "$dirs" | while read -r name; do
    d="${name:0:8}"
    if [ "$(date -d "$d" +%d 2>/dev/null)" = "01" ]; then printf '%s\n' "$name"; fi
  done | tail -n "$KEEP_MONTHLY")"
  keep="$(printf '%s\n%s\n%s\n' "$keep" "$sundays" "$mondays" | grep -v '^$' | sort -u)"
  printf '%s\n' "$dirs" | while read -r name; do
    if [ "$name" = "$STAMP" ]; then continue; fi
    if printf '%s\n' "$keep" | grep -qx "$name"; then continue; fi
    log "rotating out $name"
    rm -rf "$BACKUP_ROOT/$name"
  done
}
rotate

if [ -n "$RCLONE_REMOTE" ]; then
  if command -v rclone >/dev/null 2>&1; then
    log "copying to $RCLONE_REMOTE"
    rclone copy "$DEST" "$RCLONE_REMOTE/$STAMP" || log "warning: offsite copy failed"
  else
    log "warning: RCLONE_REMOTE is set but rclone is not installed"
  fi
fi

log "summary"
log "  directory : $DEST"
log "  dump      : $(du -h "$DEST/db.sql.gz" | cut -f1)"
log "  media     : $(du -h "$DEST/media.tar.gz" | cut -f1)"
log "  kept      : $(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -name '20*T*Z' | wc -l | tr -d ' ') directories"
