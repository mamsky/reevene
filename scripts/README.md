# Deployment scripts

These run **on the VPS**, from a checkout of this repository, with Docker
Compose v2 and a `.env` file beside `docker-compose.prod.yml`. They are not
development helpers — `npm run dev` and `npm run db:migrate` cover local work.

| Script | Purpose |
| --- | --- |
| `scripts/migrate.sh` | Apply pending SQL migrations inside the app image. |
| `scripts/deploy.sh` | Build the current commit, migrate, start, verify health. |
| `scripts/rollback.sh <tag>` | Re-point the stack at a previously built image. |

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
