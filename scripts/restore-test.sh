#!/usr/bin/env bash
# Weekly proof that the newest backup actually restores.
#
# Everything runs in a throwaway mysql:8.4 container on its own network, so the
# live database is never a restore target and never needs to be reachable. The
# container, the network and the temp directory are removed by the trap on both
# the pass and the fail path, so a failure cannot leave anything behind.
set -euo pipefail

BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/reevee}"
BACKUP_DIR="${BACKUP_DIR:-}"
MYSQL_IMAGE="${MYSQL_IMAGE:-mysql:8.4}"
SCRATCH_DB="reevee_restore_verify"

log() { printf 'restore-test: %s\n' "$*"; }
pass() { printf 'RESTORE TEST PASSED: %s\n' "$*"; exit 0; }
fail() { printf 'RESTORE TEST FAILED: %s\n' "$*" >&2; exit 1; }

if [ -z "$BACKUP_DIR" ]; then
  newest="$(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -name '20*T*Z' -printf '%f\n' 2>/dev/null | sort | tail -1)"
  if [ -z "$newest" ]; then fail "no backup directories under $BACKUP_ROOT"; fi
  BACKUP_DIR="$BACKUP_ROOT/$newest"
fi

[ -d "$BACKUP_DIR" ] || fail "no such directory: $BACKUP_DIR"
DUMP="$BACKUP_DIR/db.sql.gz"
MANIFEST="$BACKUP_DIR/manifest.txt"
MEDIA="$BACKUP_DIR/media.tar.gz"
[ -s "$DUMP" ] || fail "missing or empty $DUMP"
[ -s "$MANIFEST" ] || fail "missing or empty $MANIFEST"
[ -s "$MEDIA" ] || fail "missing or empty $MEDIA"

manifest_value() { sed -n "s/^$1=//p" "$MANIFEST" | head -1; }

log "verifying $BACKUP_DIR"
gunzip -t "$DUMP" || fail "$DUMP is corrupt (gunzip -t rejected it)"

SUFFIX="$$-$RANDOM"
CID="reevee-restore-test-$SUFFIX"
NET="reevee-restore-net-$SUFFIX"
WORK="$(mktemp -d)"
ROOT_PW="$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')"

cleanup() {
  docker rm -f "$CID" >/dev/null 2>&1 || true
  docker network rm "$NET" >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

log "starting $MYSQL_IMAGE as $CID"
docker network create "$NET" >/dev/null || fail "could not create the temporary network"
docker run -d --name "$CID" --network "$NET" \
  -e MYSQL_ROOT_PASSWORD="$ROOT_PW" "$MYSQL_IMAGE" >/dev/null \
  || fail "could not start the throwaway mysql container"

# mysqld serves a temporary socket-only instance while it initialises, so a
# ping alone can succeed too early. The SELECT 1 gate proves the real server is
# accepting client connections on TCP before the dump is piped in.
log "waiting for the throwaway mysql"
ready=0
for _ in $(seq 1 90); do
  if docker exec -e MYSQL_PWD="$ROOT_PW" "$CID" mysqladmin ping -h 127.0.0.1 -uroot --silent >/dev/null 2>&1 \
    && docker exec -e MYSQL_PWD="$ROOT_PW" "$CID" mysql -uroot -N -B -e 'SELECT 1' >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 1
done
if [ "$ready" -ne 1 ]; then
  docker logs --tail=40 "$CID" >&2 || true
  fail "the throwaway mysql did not become ready within 90s"
fi

docker exec -e MYSQL_PWD="$ROOT_PW" "$CID" mysql -uroot -e \
  "CREATE DATABASE \`$SCRATCH_DB\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci" \
  || fail "could not create $SCRATCH_DB in the throwaway container"

log "loading $DUMP"
if ! gunzip -c "$DUMP" | docker exec -i -e MYSQL_PWD="$ROOT_PW" "$CID" mysql -uroot "$SCRATCH_DB" 2>"$WORK/load.err"; then
  cat "$WORK/load.err" >&2 || true
  fail "loading the dump into $SCRATCH_DB failed"
fi

status=0
log "row counts"
for key in products productImages user siteSettings pages; do
  expected="$(manifest_value "$key")"
  if [ -z "$expected" ]; then fail "the manifest has no $key entry"; fi
  actual="$(docker exec -e MYSQL_PWD="$ROOT_PW" "$CID" mysql -uroot -N -B \
    -e "SELECT COUNT(*) FROM \`$key\`" "$SCRATCH_DB" | tr -d '\r')"
  printf 'restore-test:   %-14s %s (manifest %s)\n' "$key" "$actual" "$expected"
  if [ "$actual" != "$expected" ]; then status=1; fi
done
if [ "$status" -ne 0 ]; then fail "restored row counts do not match the manifest"; fi

mkdir -p "$WORK/media"
tar xzf "$MEDIA" -C "$WORK/media" || fail "$MEDIA could not be extracted"
MEDIA_FILES="$(find "$WORK/media" -type f | wc -l | tr -d ' ')"
EXPECTED_MEDIA="$(manifest_value media_files)"
if [ -z "$EXPECTED_MEDIA" ]; then fail "the manifest has no media_files entry"; fi
printf 'restore-test:   %-14s %s (manifest %s)\n' media_files "$MEDIA_FILES" "$EXPECTED_MEDIA"
if [ "$MEDIA_FILES" != "$EXPECTED_MEDIA" ]; then
  fail "the media archive holds $MEDIA_FILES files but the manifest says $EXPECTED_MEDIA"
fi

pass "$BACKUP_DIR restores with every count matching its manifest"
