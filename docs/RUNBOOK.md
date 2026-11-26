# Operations runbook

Procedures for the VPS that runs Reevene. Every command is written to be
copy-pasteable and is meant to be run as a sudo-capable user from
`/opt/reevee` unless stated otherwise.

Sections marked **not verified in this environment** were written from the
upstream documentation and cannot be exercised on the development machine
(rclone and logrotate are not installed there, and cron/systemd do not exist on
Windows). Everything else was executed.

| # | Procedure |
| --- | --- |
| 1 | [Install the backup schedule](#1-install-the-backup-schedule) |
| 2 | [Verify a backup is being produced](#2-verify-a-backup-is-being-produced) |
| 3 | [Restore a backup into a scratch database](#3-restore-a-backup-into-a-scratch-database) |
| 4 | [Real recovery](#4-real-recovery) |
| 5 | [Optional offsite copy](#5-optional-offsite-copy) |
| 6 | [Alert when backups stop](#6-alert-when-backups-stop) |

## 1. Install the backup schedule

`scripts/install-cron.sh` writes two files and validates both before it
finishes:

- `/etc/cron.d/reevee` — mode `644`, exactly two lines:

  ```
  15 2 * * * root /opt/reevee/scripts/backup.sh >> /var/log/reevee-backup.log 2>&1
  30 3 * * 0 root /opt/reevee/scripts/restore-test.sh >> /var/log/reevee-restore-test.log 2>&1
  ```

- `/etc/logrotate.d/reevee` — weekly rotation, 8 kept, compressed, applied to
  both logs.

```bash
sudo bash scripts/install-cron.sh
```

It refuses to write anything if a script is missing or not executable, or if
the log directory does not exist. It warns when `docker` is outside cron's
default `PATH` (`/usr/bin:/bin`) — that warning matters, because a scheduled
backup that cannot find `docker` fails every night and only tells you in the
log. If you see it, either symlink docker into `/usr/local/bin` or add a `PATH`
line to the top of `/etc/cron.d/reevee`.

Verify:

```bash
cat /etc/cron.d/reevee          # both lines, exact schedule
grep -c '' /etc/cron.d/reevee   # 2
sudo logrotate -d /etc/logrotate.d/reevee
```

The two jobs are deliberately 25 hours apart in the week: the restore drill
runs at 03:30 on Sunday, after that night's 02:15 backup, so it always proves
the newest backup rather than racing it.

`/etc/cron.d` entries carry their own user field and are read by cron directly
with a minimal environment. They do **not** need a login shell, which is why
this is not a user crontab — a user crontab would inherit whatever `PATH` and
environment the account happened to have.

## 2. Verify a backup is being produced

```bash
ls -1 /var/backups/reevee | tail -3
bash scripts/check-backup-freshness.sh
```

`check-backup-freshness.sh` exits `0` when the newest backup is under 26 hours
old and prints its age; it exits `1` when the newest backup is older than that
or when no usable backup exists; it exits `2` on a bad `MAX_AGE_HOURS` value.
The 26-hour limit leaves room for a nightly job to be late without paging you.

Each backup directory holds `db.sql.gz`, `media.tar.gz`, and `manifest.txt`. The
manifest records the git SHA, the MySQL version, and the row counts that the
restore test later asserts against.

## 3. Restore a backup into a scratch database

Safe by default: it never targets the live database.

```bash
bash scripts/restore.sh /var/backups/reevee/20260101T021500Z --yes
```

Loads into `reevee_restore_verify`, prints the row counts next to the manifest
values, and exits non-zero if any of them disagree. The script refuses to run
if `RESTORE_DATABASE` is set to the live database name.

The weekly drill does the same thing without touching the stack at all:

```bash
bash scripts/restore-test.sh
```

It starts a throwaway `mysql:8.4` container with a random root password, loads
the dump there, compares every count, and removes the container, the network and
the temp directory on both the pass and the fail path.

## 4. Real recovery

This replaces the live database and media volume. It stops the app first so no
request can write to a half-loaded database.

```bash
bash scripts/restore-prod.sh /var/backups/reevee/20260101T021500Z --yes
```

Expected downtime is the length of the dump load plus the app's start-up, which
for this catalogue is well under a minute. The script prints each step, then
polls `/api/health` for up to 60 seconds and prints the last 100 log lines if
the app does not come back.

If it exits non-zero after loading, the app is still stopped — fix the cause and
either re-run the restore or start the app with
`docker compose -f docker-compose.prod.yml start app`.

## 5. Optional offsite copy

The plan treats offsite as optional: a backup on the same disk as the database
survives a bad deploy but not a lost VPS. Configure it when the client can
accept a storage bill.

**Not verified in this environment** — `rclone` is not installed on the
development machine and the remote is account-specific.

```bash
# 1. install rclone (official install script; check the signature first)
curl https://rclone.org/install.sh | sudo bash

# 2. configure an S3-compatible remote (Backblaze B2, Cloudflare R2, Wasabi)
rclone config          # n) new remote, name it "offsite", choose the provider
rclone lsd offsite:    # must list your bucket

# 3. tell the backup script about it
sudo install -m 600 -o root -g root /dev/null /etc/reevee/backup.env
sudo tee /etc/reevee/backup.env >/dev/null <<'EOF'
RCLONE_REMOTE=offsite:reevee-backups
EOF
```

`scripts/backup.sh` sources `/etc/reevee/backup.env` when it exists and, when
`RCLONE_REMOTE` is set, copies the finished directory with
`rclone copy "$DEST" "$RCLONE_REMOTE/$STAMP"`. A failed copy logs a warning and
does not fail the backup — the local copy is the one the restore path uses.

Confirm it worked:

```bash
sudo -u root bash scripts/backup.sh     # runs now, outside the schedule
rclone ls offsite:reevee-backups | tail
```

The file is `600` and root-owned because it names a remote, and on most
providers that remote's credentials live in `/root/.config/rclone/rclone.conf`.

## 6. Alert when backups stop

Point any uptime monitor (Uptime Kuma, Healthchecks, Better Stack) at
`scripts/check-backup-freshness.sh` so a silently dead backup job pages you
instead of being discovered during an incident. The script is the whole
contract: exit `0` fresh, exit `1` stale or missing, exit `2` misconfigured.

Run it directly from the monitor's command check if the monitor runs on the
VPS. If the monitor is external, wrap it in a tiny endpoint rather than
exposing a shell script over the network — the exit code maps cleanly onto an
HTTP status.

```bash
# a manual check, exactly what the monitor runs
sudo BACKUP_ROOT=/var/backups/reevee bash scripts/check-backup-freshness.sh; echo $?
```
