#!/usr/bin/env bash
# Exit non-zero when the newest backup is too old, so an external uptime monitor
# can alert on a backup job that stopped running. A backup that silently stops
# is only discovered when it is needed, which is the worst possible time.
set -euo pipefail

BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/reevee}"
MAX_AGE_HOURS="${MAX_AGE_HOURS:-26}"

case "$MAX_AGE_HOURS" in
  ''|*[!0-9]*) printf 'freshness: MAX_AGE_HOURS must be a whole number of hours, got %s\n' "$MAX_AGE_HOURS" >&2; exit 2 ;;
esac

newest="$(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -name '20*T*Z' -printf '%f\n' 2>/dev/null | sort | tail -1)"

if [ -z "$newest" ]; then
  printf 'freshness: STALE no backup directory under %s\n' "$BACKUP_ROOT" >&2
  exit 1
fi

dir="$BACKUP_ROOT/$newest"
if [ ! -s "$dir/db.sql.gz" ]; then
  printf 'freshness: STALE newest backup %s has no db.sql.gz\n' "$newest" >&2
  exit 1
fi

mtime="$(stat -c %Y "$dir")"
now="$(date +%s)"
age_seconds=$(( now - mtime ))
limit_seconds=$(( MAX_AGE_HOURS * 3600 ))

if [ "$age_seconds" -gt "$limit_seconds" ]; then
  printf 'freshness: STALE newest=%s age_hours=%s age_seconds=%s limit_hours=%s\n' \
    "$newest" "$(( age_seconds / 3600 ))" "$age_seconds" "$MAX_AGE_HOURS" >&2
  exit 1
fi

printf 'freshness: OK newest=%s age_hours=%s age_seconds=%s limit_hours=%s\n' \
  "$newest" "$(( age_seconds / 3600 ))" "$age_seconds" "$MAX_AGE_HOURS"
