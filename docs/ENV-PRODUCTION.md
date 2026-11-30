# Production environment reference

The file `.env` on the VPS is the single source of production configuration. It
is gitignored and must never be committed or pasted into a ticket.

> There is intentionally **no `.env.prod.example` in this repository.** The
> template lives here as documentation instead. Copy the block in
> [§2](#2-the-template) into `/srv/reevee/.env` and fill in the blanks.

---

## 1. How the values are read

`.env` is consumed twice, by two different mechanisms:

| Consumer | Reads | Mechanism |
| --- | --- | --- |
| Docker Compose | `MYSQL_*`, `DOMAIN`, `HTTP_PORT`, `HTTPS_PORT` | `${VAR:?...}` interpolation in `docker-compose.prod.yml` |
| `app` container | the application variables | `env_file: .env` on the `app` service |

The `:?` form makes Compose refuse to start rather than boot a half-configured
stack. The application variables are then Zod-validated at boot by `src/env.ts`,
which exits with a key-by-key error report:

```bash
docker compose -f docker-compose.prod.yml logs app
```

---

## 2. The template

```dotenv
# ---------------------------------------------------------------- MySQL
MYSQL_ROOT_PASSWORD=""
MYSQL_DATABASE="reevene"
MYSQL_USER="reevee"
MYSQL_PASSWORD=""

# ----------------------------------------------------------- Application
DATABASE_URL="mysql://reevee:CHANGE_ME@mysql:3306/reevene"
BETTER_AUTH_SECRET=""
BETTER_AUTH_URL="https://reevene.pasteprosmana.my.id"
APP_URL="https://reevene.pasteprosmana.my.id"
MEDIA_ROOT="/data/media"
NODE_ENV="production"
NEXT_SERVER_ACTIONS_ENCRYPTION_KEY=""
SITE_TIMEZONE="Asia/Jakarta"

# ----------------------------------------------------------------- Caddy
DOMAIN="reevene.pasteprosmana.my.id"
HTTP_PORT="80"
HTTPS_PORT="443"

# ------------------------------------------------------ Seed (first boot)
SEED_ADMIN_EMAIL=""
SEED_ADMIN_PASSWORD=""
SEED_BRAND_NAME="Reevene"
```

`IMAGE_TAG` is deliberately absent. `scripts/deploy.sh` exports it from
`git rev-parse --short HEAD` so every running image is traceable to a commit. A
hardcoded value would silently pin the stack to an old build.

---

## 3. The one variable that bites

`DATABASE_URL`'s host **must be `mysql`**, not `127.0.0.1`.

```dotenv
# local development (.env.example) — MySQL published on host port 3307
DATABASE_URL="mysql://reevee:devpw@127.0.0.1:3307/reevene"

# production — the container reaches MySQL over the Compose internal network
DATABASE_URL="mysql://reevee:<password>@mysql:3306/reevene"
```

The `mysql` service publishes no host port and sits on a network marked
`internal: true`, so `127.0.0.1:3307` resolves to the app container's own
loopback and fails with `ECONNREFUSED`. The port is 3306 — MySQL's in-container
port — not the 3307 host mapping used for local development.

The password in `DATABASE_URL` must equal `MYSQL_PASSWORD`.

---

## 4. Generating secrets

Three values must be independently generated, 32+ characters each. Never reuse
one for another.

```bash
# BETTER_AUTH_SECRET
node -e "console.log(crypto.randomUUID()+crypto.randomUUID())"

# NEXT_SERVER_ACTIONS_ENCRYPTION_KEY — generate separately, do not reuse above
node -e "console.log(crypto.randomUUID()+crypto.randomUUID())"

# MYSQL_ROOT_PASSWORD and MYSQL_PASSWORD
openssl rand -base64 32
```

`src/env.ts` rejects anything shorter than 32 characters for
`BETTER_AUTH_SECRET` and `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, and refuses to
boot in production when the encryption key is absent entirely.

---

## 5. Consequences of each value

| Variable | If wrong |
| --- | --- |
| `DATABASE_URL` host | `ECONNREFUSED` in the app logs; health check never passes |
| `DATABASE_URL` password | `Access denied for user 'reevee'`; health check never passes |
| `BETTER_AUTH_SECRET` | Boot fails, or every session invalidates on each redeploy if it changes |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | Boot fails in production (required, min 32 chars) |
| `BETTER_AUTH_URL` / `APP_URL` | Secure cookies and absolute links point at the wrong origin; login silently fails |
| `MEDIA_ROOT` outside `/data/media` | Uploads land outside the `media_data` volume and vanish on the next redeploy |
| `DOMAIN` | Caddy cannot obtain a certificate; the site serves nothing on 443 |
| `SEED_ADMIN_PASSWORD` | Only affects the *first* seed. Changing it later does not rotate an existing admin's password — use `scripts/create-user.mjs`. |

---

## 6. Rotating a secret

`BETTER_AUTH_SECRET` is the emergency lever: changing it invalidates every
session at once. `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` invalidates in-flight
Server Action payloads, which is harmless — users just retry.

```bash
# on the VPS
cd /srv/reevee
cp .env .env.bak.$(date +%F-%H%M)     # rollback path
$EDITOR .env                          # replace the value
docker compose -f docker-compose.prod.yml up -d app
```

No rebuild and no migration is needed: both values are read at runtime.

---

## 7. Before the first deploy

- [ ] `DOMAIN` already has an **A record pointing at this VPS**, and the
      Cloudflare proxy is **off** (grey cloud). HTTP-01 validation fails behind
      the orange cloud unless Cloudflare is in Full/Strict mode with a valid
      origin certificate, which this stack does not provision.
- [ ] `.env` exists beside `docker-compose.prod.yml`, mode `600`, owner root.
- [ ] Every blank in the template above is filled.
- [ ] `DATABASE_URL` uses the `mysql` host and the same password as
      `MYSQL_PASSWORD`.
- [ ] `MEDIA_ROOT` is `/data/media`.
- [ ] `BETTER_AUTH_URL` and `APP_URL` are the public https origin with no
      trailing slash.
