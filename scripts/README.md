# Deployment scripts

These run **on the VPS**, from a checkout of this repository, with Docker
Compose v2 and a `.env` file beside `docker-compose.prod.yml`. They are not
development helpers — `npm run dev` and `npm run db:migrate` cover local work.

| Script | Purpose |
| --- | --- |
| `scripts/migrate.sh` | Apply pending SQL migrations inside the app image. |
| `scripts/deploy.sh` | Build the current commit, migrate, start, verify health. |
| `scripts/rollback.sh <tag>` | Re-point the stack at a previously built image. |
| `scripts/create-user.mjs` | Create an admin or staff account (there is no sign-up page). |
| `scripts/backup.sh` | Dump the database and media volume, verify them, rotate old copies. |
| `scripts/restore.sh <dir> --yes` | Load a backup into a scratch database and print its row counts. |
| `scripts/restore-test.sh` | Prove the newest backup restores, in a throwaway container. |
| `scripts/restore-prod.sh <dir> --yes` | Real recovery: replace the live database and media volume. |
| `scripts/install-cron.sh` | Install the nightly backup and weekly restore drill into `/etc/cron.d`. |
| `scripts/check-backup-freshness.sh` | Exit non-zero when the newest backup is older than 26 hours. |

## migrate.sh

```bash
bash scripts/migrate.sh
```

Runs `docker compose run --rm --no-deps app node scripts/migrate.mjs`. The
`--no-deps` matters: MySQL is already up, and starting a second one would fail
on the port-less network or, worse, migrate a fresh empty database.

The migrator lives inside the image because `mysql2`, `drizzle-orm` and
`dotenv` are webpack-inlined into the server bundle and are not resolvable as
packages in the standalone runtime. See the esbuild step in the `Dockerfile`.

Migrations are **forward-only**. There is no `down`. To undo a release that
changed the schema, restore a backup (`scripts/restore-prod.sh`).

## deploy.sh

```bash
bash scripts/deploy.sh
```

This is the whole routine deploy: `git pull` first, then run it.

1. Refuses to run if any **tracked** file is modified — a deploy must
   correspond to a commit you can check out again. Untracked files are allowed,
   because hosts with their own reverse proxy keep `docker-compose.vps.yml`
   and `backups/` beside the checkout and neither belongs in git.
2. Picks up `docker-compose.vps.yml` automatically when present. That override
   drops Caddy and publishes the app on a loopback port for hosts where nginx,
   a Cloudflare tunnel or another proxy already owns ports 80/443. The file set
   is exported as `COMPOSE_FILE`, so `migrate.sh` uses it too.
3. `IMAGE_TAG=$(git rev-parse --short HEAD)`, so every image is traceable to a
   commit.
4. Builds `reevee:$IMAGE_TAG`.
5. Runs `scripts/migrate.sh` **before** starting the new container, so the
   schema is ready when the first request arrives.
6. `docker compose up -d --remove-orphans`.
7. Polls `/api/health` from inside the container for up to 60 seconds.

On a failed health check it prints the last 100 log lines and exits non-zero.
It does **not** roll back on its own: a bad release is a human decision, and an
automatic rollback can mask a half-applied migration. Use `rollback.sh`.

## rollback.sh

```bash
bash scripts/rollback.sh 5d89d6f
```

Verifies `reevee:<tag>` exists locally, exports `IMAGE_TAG`, runs
`docker compose up -d`, then polls health. It does not rebuild and does not
touch the database.

If the bad release also changed the schema incompatibly, roll the image back
first (so the site is serving), then restore the matching backup.

## create-user.mjs

There is **no registration page**. `src/lib/auth.ts` sets
`emailAndPassword.disableSignUp: true`, so `/sign-up/email` returns 400 by
design: this is a single-tenant catalogue CMS, and an open sign-up form would let
anyone into the admin area.

```bash
npx tsx --conditions=react-server scripts/create-user.mjs <email> <password> [name] [role]
```

Example:

```bash
npx tsx --conditions=react-server scripts/create-user.mjs staff@toko.com "kata-sandi-panjang" "Staff Toko" admin
```

Plain `node` does not work: `src/lib/auth.ts` imports through the `@/` alias,
which only the tsx loader resolves from `tsconfig.json`.

- `role` defaults to `admin`; one of `admin`, `super_admin` or `user`.
  `super_admin` is required to reach `/admin/pengguna`, the only surface that can
  mint further accounts.
- Password must be at least 12 characters, matching
  `emailAndPassword.minPasswordLength`.
- It calls the admin plugin's `createUser`, the same server-side path
  `scripts/seed.ts` uses for the first admin.
- Locally it needs the same environment block as `npm run db:seed`.
- The production runner image contains only `.next/standalone`, `drizzle/` and
  `scripts/migrate.mjs` — this script is **not** in it, so the docker command
  below cannot work. In production, either seed the first account with
  `npm run db:seed` and create every further account from `/admin/pengguna`, or
  run this script from a host checkout with `DATABASE_URL` pointed at the
  production database.

The new account signs in at `/admin/login`.

## backup.sh

```bash
bash scripts/backup.sh
```

Writes one directory per run to `/var/backups/reevee/<UTC timestamp>/`
containing `db.sql.gz`, `media.tar.gz` and `manifest.txt`, then rotates old
copies. Configuration is read from `/etc/reevee/backup.env` (mode 600), and
every value can also be overridden as an environment variable — see the
`*_DEFAULT` block at the top of the script.

The script is safe to run from cron:

- **Overlapping runs exit early.** A lock is taken before anything is created.
  `flock` is used when present; otherwise an atomic `mkdir` of
  `<lock>.d` gives the same guarantee (Git Bash on Windows has no `flock`).
- **A run either produces a complete backup or nothing.** Everything is written
  into `<timestamp>.tmp` and renamed into place only after the dump is gzipped
  and `gunzip -t` passes, so a crash can never leave a directory that looks
  usable. A `trap` removes the partial tree on any failure path.
- **The database password never reaches the host process list.** It is read from
  the `mysql` container's own environment and passed to the client as
  `MYSQL_PWD`, so it is absent from both the host argv and the container argv.
- **Rotation never deletes the run that just finished.** It keeps the last 7
  daily directories, the last 4 Sundays, and the last 12 first-of-months, then
  removes the remainder.

`manifest.txt` records the stamp, the git SHA of the checkout, the MySQL
version, the database name, and the row counts for `products`,
`productImages`, `user`, `siteSettings`, `pages`, plus the number of files in
the media volume. Restore verification compares against these numbers, so they
are the contract — see `scripts/restore-test.sh`.

Set `RCLONE_REMOTE` to copy each completed directory offsite; when it is unset
the step is skipped, and when `rclone` is missing the script warns and continues
rather than failing the backup.

## restore.sh

```bash
bash scripts/restore.sh /var/backups/reevee/20260101T021500Z --yes
```

Loads a backup into a **scratch** database (`reevee_restore_verify`) so an
operator can inspect the contents. It refuses outright to target the live
database name, and refuses to run without `--yes`. Media is unpacked into a
temporary directory only — the real volume is not touched. Every row count and
the media file count are compared with `manifest.txt`, and the script exits
non-zero when any of them disagree.

## restore-test.sh

```bash
bash scripts/restore-test.sh                  # newest backup under BACKUP_ROOT
BACKUP_DIR=/var/backups/reevee/<stamp> bash scripts/restore-test.sh
```

The weekly automated proof. It starts a disposable `mysql:8.4` container on a
temporary Docker network with a random root password, waits for the server to
accept TCP connections, creates a scratch database, pipes `db.sql.gz` into it,
and asserts the row counts for `products`, `productImages`, `user`,
`siteSettings`, and `pages` match the manifest. It then untars `media.tar.gz`
into a temporary directory and compares the file count.

The live database is never a target and never has to be reachable — the whole
run happens inside the throwaway container. A `trap` removes the container, the
network, and the temp directory on **both** the pass and the fail path, so a
failed run leaves nothing running. It prints `RESTORE TEST PASSED` or
`RESTORE TEST FAILED` and exits accordingly.

## restore-prod.sh

```bash
bash scripts/restore-prod.sh /var/backups/reevee/20260101T021500Z --yes
```

The real recovery path, and the only script allowed to stop the app. It stops
`app`, drops and recreates the database, loads the dump, replaces the contents
of the media volume, runs migrations, starts `app`, and polls `/api/health` for
up to 60 seconds. On a health failure it prints the last 100 log lines and
exits non-zero without pretending the restore worked.

Migrations are a redundant safety net here — the dump already carries the
schema — so a migration failure logs a warning and lets the health check decide,
rather than leaving the site down after an otherwise successful restore.

## install-cron.sh

```bash
sudo bash scripts/install-cron.sh
```

Writes `/etc/cron.d/reevee` (mode `644`, two lines) and
`/etc/logrotate.d/reevee` (weekly, 8 rotations, compressed), then validates
both before exiting:

```
15 2 * * * root /opt/reevee/scripts/backup.sh >> /var/log/reevee-backup.log 2>&1
30 3 * * 0 root /opt/reevee/scripts/restore-test.sh >> /var/log/reevee-restore-test.log 2>&1
```

Both files are written to a temp name and `mv`d into place, so a failure part
way through cannot leave a half-written cron file that cron would skip. The
script refuses to write when a target script is missing or not executable, and
it re-reads the generated file to confirm it holds exactly two lines that each
start with five schedule fields, the user `root`, and an absolute path.

The restore drill runs at 03:30 Sunday, 25 hours after Saturday's 02:15
backup, so it always verifies the newest backup instead of racing it.

`/etc/cron.d` is used rather than a user crontab because entries there carry
their own user field and cron reads them with a fixed minimal environment — no
login shell required. That also means `docker` must be on cron's default
`PATH` (`/usr/bin:/bin`); the script warns when it is not, because a scheduled
backup that cannot find `docker` fails silently every night.

## check-backup-freshness.sh

```bash
bash scripts/check-backup-freshness.sh
BACKUP_ROOT=/var/backups/reevee MAX_AGE_HOURS=26 bash scripts/check-backup-freshness.sh
```

Exit `0` when the newest backup directory is under `MAX_AGE_HOURS` (default 26)
old and contains a non-empty `db.sql.gz`; exit `1` when it is older, missing, or
empty; exit `2` when `MAX_AGE_HOURS` is not a whole number. The 26-hour limit
absorbs a late nightly run without paging. Intended to be wired into an
external uptime monitor — see `docs/RUNBOOK.md`.

## First-time setup

Create `.env` from the template in `docs/ENV-PRODUCTION.md` §2, then:

```bash
$EDITOR .env    # fill in every value
docker compose -f docker-compose.prod.yml build
bash scripts/migrate.sh
docker compose -f docker-compose.prod.yml up -d
```

The full variable reference — including why `DATABASE_URL` must point at the
`mysql` service rather than `127.0.0.1` — is in `docs/ENV-PRODUCTION.md`.

`docker-compose.prod.yml` interpolates four `MYSQL_*` values and `DOMAIN` with
the `:?` form, so Compose refuses to start rather than booting a half-configured
stack. `src/env.ts` then Zod-validates the app's own variables at runtime and
exits on anything missing.

## Never

- `docker compose down -v` — it deletes `mysql_data` and `media_data`.
- Running `db:migrate` from the app's start command — replicas would race and a
  failure would be invisible.
- Deploying from a dirty tree.
