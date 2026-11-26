#!/usr/bin/env bash
# Install the nightly backup and the weekly restore drill into /etc/cron.d.
#
# The schedule goes into /etc/cron.d rather than a user crontab: cron reads that
# directory with a fixed environment and no login shell, which is exactly what a
# server job needs, and the file can be version controlled by being generated
# from this script instead of edited by hand on the box.
set -euo pipefail

REEVEE_DIR="${REEVEE_DIR:-/opt/reevee}"
BACKUP_LOG="${BACKUP_LOG:-/var/log/reevee-backup.log}"
RESTORE_LOG="${RESTORE_LOG:-/var/log/reevee-restore-test.log}"
CRON_FILE="${CRON_FILE:-/etc/cron.d/reevee}"
LOGROTATE_FILE="${LOGROTATE_FILE:-/etc/logrotate.d/reevee}"
BACKUP_SCHEDULE="${BACKUP_SCHEDULE:-15 2 * * *}"
RESTORE_SCHEDULE="${RESTORE_SCHEDULE:-30 3 * * 0}"

log() { printf 'install-cron: %s\n' "$*"; }
die() { printf 'install-cron: %s\n' "$*" >&2; exit 1; }

for script in backup.sh restore-test.sh; do
  target="$REEVEE_DIR/scripts/$script"
  [ -f "$target" ] || die "missing $target"
  [ -x "$target" ] || die "$target is not executable; run chmod +x $target"
done

LOG_DIR="$(dirname "$BACKUP_LOG")"
[ -d "$LOG_DIR" ] || die "log directory $LOG_DIR does not exist"

# cron runs with PATH=/usr/bin:/bin, so a docker binary that lives anywhere else
# would make every scheduled backup fail with "docker: not found".
if ! command -v docker >/dev/null 2>&1; then
  log "WARNING: docker is not on PATH; the nightly backup will fail until it is installed"
else
  docker_path="$(command -v docker)"
  case "$docker_path" in
    /usr/bin/*|/bin/*) ;;
    *) log "WARNING: docker is at $docker_path, which cron's default PATH (/usr/bin:/bin) does not include; symlink it into /usr/local/bin and add that to the cron PATH or the nightly backup will fail with 'docker: not found'" ;;
  esac
fi

BACKUP_LINE="$BACKUP_SCHEDULE root $REEVEE_DIR/scripts/backup.sh >> $BACKUP_LOG 2>&1"
RESTORE_LINE="$RESTORE_SCHEDULE root $REEVEE_DIR/scripts/restore-test.sh >> $RESTORE_LOG 2>&1"

CRON_DIR="$(dirname "$CRON_FILE")"
[ -d "$CRON_DIR" ] || die "$CRON_DIR does not exist"
CRON_TMP="$(mktemp "$CRON_DIR/.reevee-cron.XXXXXX" 2>/dev/null)" \
  || die "cannot write to $CRON_DIR; run as root or set CRON_FILE to a writable path"
trap 'rm -f "$CRON_TMP"' EXIT
printf '%s\n' "$BACKUP_LINE" "$RESTORE_LINE" > "$CRON_TMP"
chmod 644 "$CRON_TMP"
if [ "$(id -u)" -eq 0 ]; then chown root:root "$CRON_TMP"; fi
mv "$CRON_TMP" "$CRON_FILE"
trap - EXIT

# A cron.d entry that cron silently ignores is worse than no entry at all, so
# the generated file is checked against the format cron actually parses:
# five schedule fields, the user, then the command.
CRON_LINES="$(grep -c '' "$CRON_FILE")"
[ "$CRON_LINES" -eq 2 ] || die "$CRON_FILE has $CRON_LINES lines; expected exactly 2"
grep -Eq '^([0-9*/,-]+ +){5}root +/' "$CRON_FILE" \
  || die "$CRON_FILE does not start both lines with five schedule fields, the user 'root', and an absolute command"
grep -qF "$REEVEE_DIR/scripts/backup.sh" "$CRON_FILE" || die "$CRON_FILE is missing the backup command"
grep -qF "$REEVEE_DIR/scripts/restore-test.sh" "$CRON_FILE" || die "$CRON_FILE is missing the restore-test command"

if command -v run-parts >/dev/null 2>&1; then
  if run-parts --test "$CRON_DIR" 2>/dev/null | grep -qxF "$CRON_FILE"; then
    log "run-parts accepts $CRON_FILE"
  else
    log "WARNING: run-parts --test $CRON_DIR does not list $CRON_FILE; check the filename characters"
  fi
fi

LOGROTATE_TMP="$(mktemp "$(dirname "$LOGROTATE_FILE")/.reevee-logrotate.XXXXXX" 2>/dev/null)" \
  || die "cannot write beside $LOGROTATE_FILE; run as root or set LOGROTATE_FILE"
trap 'rm -f "$LOGROTATE_TMP"' EXIT
cat > "$LOGROTATE_TMP" <<ROTATE
$BACKUP_LOG $RESTORE_LOG {
    weekly
    rotate 8
    missingok
    notifempty
    compress
    delaycompress
}
ROTATE
chmod 644 "$LOGROTATE_TMP"
if [ "$(id -u)" -eq 0 ]; then chown root:root "$LOGROTATE_TMP"; fi
mv "$LOGROTATE_TMP" "$LOGROTATE_FILE"
trap - EXIT

if command -v logrotate >/dev/null 2>&1; then
  logrotate -d "$LOGROTATE_FILE" >/dev/null 2>&1 \
    || die "logrotate rejected $LOGROTATE_FILE; run 'logrotate -d $LOGROTATE_FILE' to see why"
  log "logrotate accepts $LOGROTATE_FILE"
else
  log "WARNING: logrotate is not installed; $LOGROTATE_FILE will not be applied"
fi

if command -v systemctl >/dev/null 2>&1; then
  if systemctl is-active --quiet cron 2>/dev/null || systemctl is-active --quiet crond 2>/dev/null; then
    log "cron is running"
  else
    log "WARNING: cron is not running; enable it with 'systemctl enable --now cron' or the schedule will never fire"
  fi
else
  log "WARNING: systemctl is unavailable, so the cron service state could not be checked"
fi

log "installed $CRON_FILE"
log "  backup        $BACKUP_SCHEDULE -> $BACKUP_LOG"
log "  restore test  $RESTORE_SCHEDULE -> $RESTORE_LOG"
log "installed $LOGROTATE_FILE (weekly, 8 rotations)"
