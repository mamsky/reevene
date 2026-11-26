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

1. Refuses to run unless `git status --porcelain` is empty — a deploy must
   correspond to a commit you can check out again.
2. `IMAGE_TAG=$(git rev-parse --short HEAD)`, so every image is traceable to a
   commit.
3. Builds `reevee:$IMAGE_TAG`.
4. Runs `scripts/migrate.sh` **before** starting the new container, so the
   schema is ready when the first request arrives.
5. `docker compose up -d --remove-orphans`.
6. Polls `/api/health` from inside the container for up to 60 seconds.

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
node scripts/create-user.mjs <email> <password> [name] [role]
```

Example:

```bash
node scripts/create-user.mjs staff@toko.com "kata-sandi-panjang" "Staff Toko" admin
```

- `role` defaults to `admin`; pass `user` for a read-only account.
- Password must be at least 12 characters, matching
  `emailAndPassword.minPasswordLength`.
- It calls the admin plugin's `createUser`, the same server-side path
  `scripts/seed.ts` uses for the first admin.
- Locally it needs the same environment block as `npm run db:seed`; on the VPS
  run it through the app image so it picks up `.env`:

```bash
docker compose -f docker-compose.prod.yml run --rm --no-deps \
  -e NODE_ENV=production app node scripts/create-user.mjs \
  staff@toko.com "kata-sandi-panjang" "Staff Toko" admin
```

The new account signs in at `/admin/login`, then enrols in 2FA on first visit.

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
`productImages`, `user`, plus the number of files in the media volume. Restore
verification compares against these numbers, so they are the contract — see
`scripts/restore-test.sh`.

Set `RCLONE_REMOTE` to copy each completed directory offsite; when it is unset
the step is skipped, and when `rclone` is missing the script warns and continues
rather than failing the backup.

## First-time setup

```bash
cp .env.prod.example .env    # then fill in every value
docker compose -f docker-compose.prod.yml build
bash scripts/migrate.sh
docker compose -f docker-compose.prod.yml up -d
```

`docker-compose.prod.yml` interpolates four `MYSQL_*` values and `DOMAIN` with
the `:?` form, so Compose refuses to start rather than booting a half-configured
stack. `src/env.ts` then Zod-validates the app's own variables at runtime and
exits on anything missing.

## Never

- `docker compose down -v` — it deletes `mysql_data` and `media_data`.
- Running `db:migrate` from the app's start command — replicas would race and a
  failure would be invisible.
- Deploying from a dirty tree.
