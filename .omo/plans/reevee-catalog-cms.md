# reevee-catalog-cms - Work Plan

## TL;DR (For humans)

**Apa yang dibangun.** Satu situs katalog produk + profil usaha berbasis Next.js 16.4 (App Router, TypeScript strict, Tailwind v4) dengan database MySQL 8.4 lewat Drizzle ORM, dijalankan sebagai tiga container Docker di VPS-mu (aplikasi, MySQL, Caddy untuk HTTPS otomatis). Semua isi situs — banner, produk, foto, harga, stok, teks Tentang/Cara Pesan/Kontak, alamat, peta, sosial, nomor WhatsApp, sampai template pesan WhatsApp — dapat diubah dari CMS admin tanpa menyentuh kode.

**Untuk siapa.** (1) Pembeli yang datang dari link Instagram/TikTok/WhatsApp di HP: lihat produk, harga, stok, lalu satu tap membuka WhatsApp dengan pesan yang sudah berisi nama produk. (2) Admin non-teknis: login password + kode 6 digit, kelola produk dan konten. (3) Kamu sebagai operator: deploy satu perintah, rollback satu perintah, backup harian yang terbukti bisa di-restore.

**Bagaimana keamanannya.** Login admin tanpa registrasi publik, wajib TOTP 2FA, rate limit tersimpan di database (bertahan setelah restart), otorisasi dicek ulang di setiap Server Action (bukan hanya di proxy), validasi Zod di server, upload divalidasi dari magic bytes lalu di-re-encode ulang dengan sharp, audit log dengan snapshot before/after, CSP + HSTS + nosniff + frame-ancestors, port database tidak terbuka ke internet, dan SSH tanpa login password.

**Berapa lama.** 48 tugas dalam 7 wave, lalu 4 tugas verifikasi akhir. W0 fondasi & database · W1 autentikasi & media · W2 inti CMS · W3 pelengkap CMS · W4 situs publik · W5 hardening · W6 operasi & deploy. Setiap tugas punya kriteria penerimaan yang bisa dijalankan agent, dua skenario QA (jalur sukses dan jalur gagal) dengan perintah persis dan path bukti, plus satu commit.

**Cara memulai.** Buka sesi worker baru dan jalankan `$ulw-execute` dengan plan ini. Eksekutor mengerjakan T1 sampai T48 berurutan, lalu F1–F4. Jangan lompati W0 — semua wave lain bergantung pada skema database dan helper yang dibuat di sana.

**Yang tidak dibuat.** Tidak ada cart, checkout, pembayaran, ongkir, atau pengurangan stok otomatis. Tidak ada registrasi publik, multi-toko, blog, komentar, rating, i18n, WYSIWYG, atau analytics pihak ketiga. Form kontak hanya membuka WhatsApp/email — tidak ada pesan yang disimpan di server.

**Risiko yang sudah dijinakkan.** (a) Next 16 mengganti `middleware.ts` menjadi `proxy.ts` — ditangani di T10. (b) `sharp` tidak ikut tersalin ke output standalone dan bikin crash saat runtime — ditangani `outputFileTracingIncludes` di T35 plus smoke test di T40. (c) Rate limit Better Auth default-nya di memori dan hilang saat restart — dipindah ke database di T8. (d) CSP nonce mematikan static rendering — karena itu nonce hanya dipakai di `/admin/*` (T36). (e) Build Next di VPS kecil bisa kehabisan RAM — ada swap guard di runbook T48. (f) Foto produk hilang saat rebuild image — disimpan di volume `media_data` (T41).

**Satu hal yang harus kamu lakukan sendiri.** Ganti nomor WhatsApp placeholder `628000000000` di menu Pengaturan sebelum situs dipublikasikan — admin akan menampilkan banner peringatan selama nomor itu belum diganti.


## Scope

### Affected user and ideal state

Three people are touched by this output.

**U1 — Pembeli (mobile buyer).** Arrives from an Instagram/TikTok/WhatsApp link on a mid-range Android phone over mobile data. Today there is no site at all, so the only path to a price is asking in a DM. After: the link opens a fast catalog, they see photo + price + stock, and one tap opens WhatsApp with the product already named in the message.

**U2 — Admin / pemilik usaha (non-technical owner).** Works from a phone or a laptop. Today every content change needs a developer. After: logs in with a password plus a 6-digit code, edits the banner, page copy, contact details, and WhatsApp number, manages products with photos/price/stock, and sees the public site change immediately.

**U3 — Developer / operator (the user).** Has a VPS with root SSH and an owned domain, but no application. After: one command deploys, one command rolls back, a daily backup exists and a weekly automated test proves it restores, and no secret ever reaches git or the client bundle.

| Row | Ideal state | Why it matters |
| --- | --- | --- |
| IS-1 | Home (banner, featured products, product list) reaches LCP < 2.5 s on a mid-range Android over 4G with no layout shift. | Most traffic is social referral on mobile; a slow page loses the order. |
| IS-2 | Every product card shows photo, name, Rupiah-formatted price, and stock status; a sold-out product is clearly marked and its order button is inert. | Prevents wasted WhatsApp chats and disappointed buyers. |
| IS-3 | Pressing "Pesan via WA" opens WhatsApp with the message pre-filled including the product name, price, and link. The buyer only presses send. | Removing typing friction is the single biggest conversion lever. |
| IS-4 | About, How to Order, and Contact render admin-authored content (text, steps, address, map, socials), never hardcoded strings. | The owner can change business info without a developer. |
| IS-5 | Admin signs in with email + password then a TOTP code; a wrong credential never reveals whether the email exists; repeated attempts are throttled across processes and across restarts. | The only door into the CMS must survive brute force and credential stuffing. |
| IS-6 | Admin creates/edits/deletes products (photos, price, stock, description) and the change appears on the public site without a rebuild and without stale data. | Stock changes daily; stale data means wrong orders. |
| IS-7 | Uploads reject non-images, oversized files, and SVG/HTML disguised as images; accepted files are re-encoded and served with safe headers. | Upload is the number-one RCE/XSS vector in a CMS. |
| IS-8 | Every admin mutation is validated server-side, authorized server-side, and recorded in an audit log (actor, time, before/after). | Client-side checks are bypassable; the log enables abuse detection. |
| IS-9 | If the admin leaves a section empty, the public site hides that section or shows a placeholder — never `undefined`, never a 500. | A non-technical editor will leave fields empty. |
| IS-10 | The site sends strict security headers (CSP, HSTS, nosniff, frame-ancestors), omits `X-Powered-By`, and carries no secret in the client bundle or in git. | Blocks the most common automated attack classes and credential leaks. |
| IS-11 | The operator can restore the entire site (DB + images) from a documented backup in under 30 minutes, and **the backup is proven restorable** because an automated restore test runs weekly. | Host loss, bad deletes, or ransomware must not be fatal; an untested backup is not a backup. |
| IS-12 | An admin who leaves can be cut off instantly (revoke all sessions + change password + reset 2FA). | Staff turnover is the most common credential leak in small businesses. |
| IS-13 | Shipping a new version is one command, and rolling back to the previous version is one command, with no manual database surgery. | Fear of deploying makes people stop patching dependencies — and that becomes the vulnerability. |
| IS-14 | Product photos survive a redeploy, a container restart, and an image rebuild. | If media lives inside the image, every deploy wipes the catalog. |
| IS-15 | The VPS exposes no database port to the internet; only 80/443 are open; SSH refuses password login. | An internet-facing database is the fastest route to ransomware. |
| IS-16 | The public site stays reachable while an admin edits, and a failed edit leaves no half-written data. | Multi-table edits (product + photos) must be atomic. |

| Row | Gap vs today | Why | Closed by |
| --- | --- | --- | --- |
| GAP-1 | No application and no public pages exist. | There is no self-owned catalog channel. | T1, T27–T33 |
| GAP-2 | No product model (photos/price/stock) and no sold-out state. | There is no product data source. | T4, T21–T22, T29 |
| GAP-3 | No WhatsApp number, message template, or order button. | There is no conversion path to WhatsApp. | T23, T29, T31 |
| GAP-4 | No content store an admin can edit. | All copy would be hardcoded. | T4, T23–T25, T32–T33 |
| GAP-5 | No authentication, session, 2FA, or login throttling. | `/admin` would be open or absent. | T8–T14 |
| GAP-6 | No product CRUD and no public view invalidation. | The admin cannot manage the catalog. | T21–T22, T28–T31 |
| GAP-7 | No upload path, file-type validation, or re-encode pipeline. | Raw uploads are an RCE/XSS risk. | T16–T17, T38 |
| GAP-8 | No server-side validation, per-action authorization, or audit log. | Unguarded Server Actions mean IDOR and privilege escalation. | T11, T18, T20–T25, T37 |
| GAP-9 | No fallback strategy for empty content. | The site would render `undefined` when a field is cleared. | T27–T34 |
| GAP-10 | No security headers, CSP, or secret management. | XSS/clickjacking exposure and env leaks. | T35–T36, T39 |
| GAP-11 | No Dockerfile, compose file, reverse proxy, or deploy pipeline. | The VPS is empty; there is no way to run the app. | T40–T42 |
| GAP-12 | No revoke-session / change-password / reset-2FA UI. | An admin account cannot be secured when staff leave. | T15 |
| GAP-13 | No persistent volume for media. | Photos would vanish on every image rebuild. | T16, T41 |
| GAP-14 | No backup, restore test, or recovery runbook. | There is no path back from data loss. | T44–T46, T48 |
| GAP-15 | No firewall, SSH hardening, or Docker network isolation. | A fresh VPS is exposed by default: password SSH, open ports. | T41, T43 |
| GAP-16 | No database transactions for multi-table operations. | A product + photo edit can persist halfway on failure. | T21, T22 |

### Components

| id | Outcome | Evidence path |
| --- | --- | --- |
| C1 | Foundation & data layer: Next 16.4 + strict TS + Tailwind v4, validated env, MySQL 8.4 via Drizzle, migrations, idempotent seed, transactions. | `src/lib/db/`, `drizzle/`, `src/env.ts` |
| C2 | Public site: Home, About, How to Order, Contact, product list, product detail, SEO, graceful-empty. | `src/app/(public)/` |
| C3 | WhatsApp order flow: admin-editable template, product placeholders, server-rendered button, sold-out state. | `src/lib/whatsapp.ts`, `src/components/wa-order-button.tsx` |
| C4 | Admin auth: Better Auth + admin plugin + mandatory TOTP, signup disabled, DB-backed rate limit, secure cookies, 8 h session, revoke, change password. | `src/lib/auth.ts`, `src/app/api/auth/[...all]/route.ts` |
| C5 | CMS admin: shell, product CRUD + gallery, categories, banner, pages, order steps, socials, site settings, media library, trash, audit log. | `src/app/(admin)/admin/`, `src/app/actions/` |
| C6 | Security & operations: CSP/headers, upload validation, audit, multi-stage Dockerfile, compose (app + mysql + caddy), firewall, backup + restore test, runbook, E2E. | `src/proxy.ts`, `next.config.ts`, `Dockerfile`, `docker-compose.prod.yml`, `scripts/`, `e2e/` |

### Scope IN

- Four public pages plus product list and product detail, all content editable from the CMS.
- CMS admin: products + photo gallery + categories, banner, pages (About / How to Order / Contact), order steps, socials, site settings (including WhatsApp number and message template), media library, trash/restore, audit log, change password, revoke sessions, reset 2FA.
- Admin login with no public registration, mandatory TOTP 2FA, encrypted backup codes, database-backed rate limiting.
- WhatsApp order button with an auto-filled message containing the product name.
- Hardening: CSP/headers, server-side validation, upload hardening, audit trail, secret management, dependency audit, firewall + SSH hardening, Docker network isolation.
- Docker: multi-stage Dockerfile, production compose, Caddy automatic TLS, persistent volumes, healthchecks, non-root.
- Backup/restore: cron + rotation + automated restore test + a tested runbook.
- Indonesian admin documentation and an operator runbook.
- Tests: Playwright E2E for critical flows + Vitest units.

### Scope OUT (Must NOT have)

- Checkout, online payment, shipping cost, order totals.
- **Amended 2026-11-23 (scope amendment, user request):** a *client-side* cart is now
  IN scope. It stores selections in `localStorage`, clamps quantity to `product.stock`,
  and composes a multi-line WhatsApp message. It deliberately does NOT create an order
  row, decrement stock, calculate shipping, or take payment — those remain out of scope.
  Source: user request "produk bisa di masukkan ke dalam keranjang atau bisa pesan
  langsung dari WA, buat juga agar terlihat masih tersedia atau sudah sold, tampilkan
  juga qtynya". Implemented as tasks T49–T51.
- Automatic stock decrement on WhatsApp click (no server-side transaction exists; stock is managed manually by the admin).
- Public registration, multi-tenant, multi-store.
- Tiered user management UI (single `admin` role; additional admins are created by the seed script).
- Blog, newsletter, comments, ratings, wishlist.
- Multi-language / i18n.
- Free-form WYSIWYG HTML or `dangerouslySetInnerHTML` fed by admin input.
- Marketplace or payment-gateway integrations.
- Native mobile app.
- Third-party analytics that load external scripts.
- A database-backed contact inbox (decision: deep link only).
- Runtime `next/image` optimization (decision: pre-generated WebP variants).
- Kubernetes, load balancer, multi-node, Redis (one VPS, three containers).
- S3/R2 object storage for media (local volume is sufficient; rclone is only for offsite backups).

### Assumptions (announced defaults, reversible)

| Assumption | Default | Reversible |
| --- | --- | --- |
| UI language | Indonesian for site and admin; code and comments in English. | Yes |
| Product data shape | Multi-photo (max 8), category, unique slug, Markdown description, integer Rupiah price, stock, `is_featured`, `is_active`, `sort_order`, soft delete + trash. | Yes |
| Text editor | Markdown, rendered without raw HTML. | Yes |
| Test strategy | tests-after: Playwright E2E + Vitest; QA executed by the agent with evidence. | Yes |
| Admin session | `expiresIn` 8 h, `updateAge` 15 min. | Yes |
| WhatsApp number | E.164 digits without `+`, seeded placeholder `628000000000` plus a warning banner in admin until replaced. | Yes |
| Public API surface | No public REST API; mutations via Server Actions + Zod; only `/api/auth/*` and `/media/*` are routes. | Yes |
| Offsite backup | Script supports rclone; the operator supplies credentials. Default is local + rotation, with offsite documented as production-required. | Yes |
| Build location | On the VPS with a swap guard; the CI-build path is documented but not required. | Yes |

## Verification strategy

Every task carries agent-executable acceptance criteria and two QA scenarios (happy path + failure path) with an exact command and an evidence path under `.omo/evidence/t<N>-<slug>/`. Evidence is a saved command transcript or screenshot, never a claim.

Test layers, in the order the executor should trust them:

1. **Static gates** — `npm run typecheck` and `npm run lint` must exit 0 on every task.
2. **Unit (Vitest)** — pure logic: env parsing, Rupiah formatting, slug generation, WhatsApp template interpolation, Markdown sanitization, upload validation decisions. Command: `npm run test -- --run`.
3. **Integration (Vitest, real MySQL)** — schema constraints, unique slugs, soft-delete filtering, transaction rollback on failure, rate-limit persistence. Command: `npm run test:integration -- --run` against the compose MySQL service.
4. **End-to-end (Playwright)** — the three flows that carry the business: public browse → WhatsApp link; admin login → 2FA → product create → public page reflects it; upload rejection of a malicious file. Command: `npx playwright test`.
5. **Operational** — `docker compose build`, `docker compose up -d`, healthcheck green, `/media/<key>` serves a real uploaded file, `scripts/restore-test.sh` exits 0 with matching row counts.
6. **Security** — header assertions via `curl -sI`, CSP nonce presence on `/admin/*` and absence on `/`, `npm audit --omit=dev`, and a secret scan that greps the built `.next/static` bundle for every value in `.env`.

A task is only `[x]` when its acceptance criteria pass AND both QA scenarios have evidence files on disk. `F3` re-runs the E2E and operational layers from a clean checkout.

## Execution strategy

Waves run in order; tasks inside a wave may run in parallel where the `Parallelization` line says so. Every wave ends with a green `npm run typecheck && npm run lint && npm run build`.

| Wave | Theme | Tasks | Gate to leave the wave |
| --- | --- | --- | --- |
| W0 | Foundation and data layer | T1–T7 | `npm run db:migrate` and `npm run db:seed` are idempotent; a second seed run changes nothing. |
| W1 | Authentication and media plumbing | T8–T16 | An unauthenticated request to `/admin` redirects to `/admin/login`; a fresh admin is forced into 2FA setup. |
| W2 | CMS core | T17–T23 | A product created in admin is visible at `/produk` on the next request. |
| W3 | CMS extras | T24–T26 | Every editable string on the public site has an admin field that controls it. |
| W4 | Public site | T27–T34 | All four pages render with an empty database without throwing. |
| W5 | Hardening | T35–T39 | Header assertions pass; secret scan finds nothing; authz sweep checklist is complete. |
| W6 | Operations | T40–T48 | `docker compose up -d` on the VPS serves the site over HTTPS, and `restore-test.sh` exits 0. |

Dependency spine (do not reorder across these edges): T1 → T2 → T3 → T4 → T5 → T6; T4 → T8 → T9 → T10 → T11 → T12 → T13 → T14 → T15; T3 → T16 → T17; T11 → T18 → T20 → T21 → T22; T17 → T21; T23 → T29 → T31; T34 → T35 → T36; T36 → T47; T40 → T41 → T42; T44 → T45 → T46.

## Todos

### W0 — Foundation and data layer

- [x] 1. Scaffold the Next.js 16.4 LTS app with strict TypeScript, Tailwind v4, and the full npm script surface
  - **What to do**: From `D:\belajar\belajar\reevene`, run `npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm`, accepting the default (Turbopack for dev is fine; production `next build` stays on the standard compiler). Then `npm install next@^16.4.6 react@^19.3.0 react-dom@^19.3.0` and `npm install -D tsx dotenv otplib @types/node`. `tsx` and `dotenv` are needed by the T3 QA command and by `scripts/migrate.mjs`, so they must exist from the first task onward; `otplib` is needed by the T13 and T47 Playwright specs to generate TOTP codes. Set in `tsconfig.json`: `"strict": true`, `"noUncheckedIndexedAccess": true`, `"noImplicitOverride": true`, `"forceConsistentCasingInFileNames": true`. Add `.node-version` containing `22`. Replace `package.json` scripts with: `dev`, `build`, `start`, `lint`, `typecheck` (`tsc --noEmit`), `test` (`vitest`), `test:integration` (`vitest --config vitest.integration.config.ts`), `test:e2e` (`playwright test`), `db:generate` (`drizzle-kit generate`), `db:migrate` (`node scripts/migrate.mjs`), `db:seed` (`tsx scripts/seed.ts`). Extend `.gitignore` with `.env`, `.env.*`, `!.env.example`, `!.env.prod.example`, `media/`, `.omo/evidence/`, `test-results/`, `playwright-report/`. Delete the default `src/app/page.tsx` body and `public/*.svg` placeholders.
  - **Must NOT do**: Do not enable `cacheComponents` or `experimental.ppr`. Do not create `middleware.ts` (Next 16 uses `proxy.ts`; that file arrives in T10). Do not add a UI component library, a state manager, or an ORM alternative. Do not commit `.env`.
  - **Closes**: GAP-1
  - **Parallelization**: Sequential first task; nothing runs before it.
  - **References (executor has NO interview context)**: nextjs.org/docs/app/getting-started/installation (Node >= 20.9 requirement); nextjs.org/blog/next-16 (`middleware.ts` renamed to `proxy.ts`); nextjs.org/blog/next-16-4 (Cache Components default-on for new apps — deliberately declined here).
  - **Acceptance criteria (agent-executable)**: `node -p "require('./node_modules/next/package.json').version"` prints a version `>= 16.4.6`. `npm run typecheck` exits 0. `npm run build` exits 0 and prints a route table. `ls src/middleware.ts` fails (file must not exist). `node -p "require('./tsconfig.json').compilerOptions.strict"` prints `true`.
  - **QA scenarios (exact tool + invocation, happy + failure, Evidence path)**:
    - Happy: `npm run build > .omo/evidence/t01-scaffold/build.log 2>&1; echo "exit=$?" >> .omo/evidence/t01-scaffold/build.log`.
    - Failure: introduce `const x: string = 1;` in `src/app/page.tsx`, run `npm run typecheck > .omo/evidence/t01-scaffold/typecheck-fail.log 2>&1; echo "exit=$?" >> .omo/evidence/t01-scaffold/typecheck-fail.log`, assert exit is non-zero, then revert the line and confirm exit 0 again.
  - **Commit**: `chore: scaffold next 16.4 app with strict typescript and tailwind v4`
  - **Recommended task executor category**: unspecified-low

- [x] 2. Add a fail-fast, Zod-validated environment module
  - **What to do**: Create `src/env.ts` guarded by `import "server-only"`. Parse `process.env` with Zod and export a frozen typed object. Required keys: `DATABASE_URL` (must start `mysql://`), `BETTER_AUTH_SECRET` (min 32 chars), `BETTER_AUTH_URL` (valid URL), `APP_URL` (valid URL), `MEDIA_ROOT` (default `/data/media`), `NODE_ENV` (enum). Optional with production assertions: `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` (min 32 chars; throw at import when `NODE_ENV === "production"` and absent), `SITE_TIMEZONE` (default `Asia/Jakarta`). On parse failure, throw an `Error` whose message lists every invalid key with the reason — never a bare Zod dump. Create `.env.example` documenting every key with a placeholder and a one-line comment; the WhatsApp number placeholder is `628000000000`. Add `import "server-only"` so a client import fails at build time.
  - **Must NOT do**: Do not expose any of these through `NEXT_PUBLIC_*`. Do not read `process.env` directly anywhere else in the codebase — every other module imports from `src/env.ts`. Do not add a dotenv load to this module (Next loads `.env` itself; the seed and migrate scripts load dotenv explicitly).
  - **Closes**: GAP-10
  - **Parallelization**: After T1. Can run parallel with T3.
  - **References (executor has NO interview context)**: nextjs.org/docs/app/guides/environment-variables (bundling rules and `NEXT_PUBLIC_` inlining); nextjs.org/docs/app/api-reference/config/next-config-js/output (`.env` in the build context is copied into `.next/standalone`, so secrets must be runtime-only); github.com/vercel/next.js/tree/canary/examples/with-docker.
  - **Acceptance criteria (agent-executable)**: With a valid `.env`, `node --experimental-strip-types -e "import('./src/env.ts')"` succeeds. Removing `BETTER_AUTH_SECRET` from the environment makes the same command exit non-zero with a message naming `BETTER_AUTH_SECRET`. `.env.example` exists and lists every key read in `src/env.ts` (assert by grepping both).
  - **QA scenarios**: Happy: `npx tsx -e "import('./src/env.ts').then(m=>console.log(Object.keys(m.env)))" > .omo/evidence/t02-env/happy.log 2>&1` and assert the key list includes `DATABASE_URL` and `BETTER_AUTH_SECRET`. Failure: `BETTER_AUTH_SECRET= npx tsx -e "import('./src/env.ts')" > .omo/evidence/t02-env/fail.log 2>&1; echo "exit=$?" >> .omo/evidence/t02-env/fail.log` and assert non-zero.
  - **Commit**: `feat(env): validate configuration with zod and fail fast on boot`
  - **Recommended task executor category**: unspecified-low

- [x] 3. Wire the Drizzle ORM client and drizzle-kit configuration for MySQL 8.4
  - **What to do**: `npm install drizzle-orm mysql2 && npm install -D drizzle-kit`. Create `src/lib/db/index.ts`: build a `mysql2/promise` pool from `env.DATABASE_URL` with `connectionLimit: 10`, `waitForConnections: true`, `enableKeepAlive: true`, `timezone: "Z"`, `charset: "utf8mb4"`; wrap it in `drizzle({ client: pool, schema, mode: "default" })`; cache the pair on `globalThis` so hot reload does not leak pools in dev. Export `db` and `pool`. Create `drizzle.config.ts` with `dialect: "mysql"`, `schema: "./src/lib/db/schema.ts"`, `out: "./drizzle"`, `dbCredentials: { url: process.env.DATABASE_URL! }`, `strict: true`, `verbose: true`. Export the inferred types `type Db = typeof db`.
  - **Must NOT do**: Do not create a second connection pool anywhere. Do not use `mysql.createConnection` (single connection breaks under concurrency). Do not put business logic in this file.
  - **Closes**: GAP-2
  - **Parallelization**: After T2; parallel with T4 (schema file is created by T4, so T3's `schema` import may be a stub until T4 lands — create an empty `export {}` placeholder to keep the build green).
  - **References (executor has NO interview context)**: orm.drizzle.team/docs/get-started-mysql (pool → `drizzle({ client })`); orm.drizzle.team/docs/drizzle-config-file (`dialect: "mysql"`, `dbCredentials.url`).
  - **Acceptance criteria (agent-executable)**: `npx tsc --noEmit` exits 0. With the compose MySQL up, `npx tsx -e "import('./src/lib/db').then(async m=>{const r=await m.pool.query('SELECT VERSION() v'); console.log(r[0]); await m.pool.end()})"` prints a version string starting `8.4`.
  - **QA scenarios**: Happy: the version query above, output to `.omo/evidence/t03-drizzle/connect.log`. Failure: set `DATABASE_URL=mysql://bad:bad@127.0.0.1:3306/nope` and run the same query, capturing `.omo/evidence/t03-drizzle/connect-fail.log`, asserting a connection error and no unhandled rejection crash.
  - **Commit**: `feat(db): add drizzle client and drizzle-kit config for mysql 8.4`
  - **Recommended task executor category**: unspecified-low

- [x] 4. Define the complete database schema with relations, indexes, and constraints
  - **What to do**: Create `src/lib/db/schema.ts` using `drizzle-orm/mysql-core`. Use `mysqlTable`, `varchar`, `text`, `int`, `boolean`, `timestamp`, `json`, `mysqlEnum`, `index`, `uniqueIndex`, `foreignKey`. Every table gets `id: varchar("id", { length: 36 }).primaryKey().$defaultFn(() => crypto.randomUUID())` unless noted. Charset/collation on every table: `mysqlTable(..., (t) => [...], { charset: "utf8mb4", collation: "utf8mb4_0900_ai_ci" })`. Tables and required columns:
    - `user` (Better Auth shape): `name`, `email` (unique), `emailVerified` bool, `image` nullable, `createdAt`, `updatedAt`, `role` varchar default `"user"`, `banned` bool default false, `banReason` nullable, `banExpires` nullable, `twoFactorEnabled` bool default false.
    - `session`: `expiresAt`, `token` (unique), `createdAt`, `updatedAt`, `ipAddress` nullable, `userAgent` nullable, `userId` FK → `user.id` cascade, `impersonatedBy` nullable.
    - `account`: `accountId`, `providerId`, `userId` FK cascade, `accessToken`, `refreshToken`, `idToken`, `accessTokenExpiresAt`, `refreshTokenExpiresAt`, `scope`, `password` nullable, `createdAt`, `updatedAt`.
    - `verification`: `identifier`, `value`, `expiresAt`, `createdAt`, `updatedAt`.
    - `twoFactor`: `secret`, `backupCodes` (text), `userId` FK cascade, index on `userId`.
    - `rateLimit`: `key` varchar(255) unique, `count` int, `lastRequest` bigint (store epoch ms).
    - `categories`: `name`, `slug` unique, `description` nullable, `sortOrder` int default 0, timestamps.
    - `products`: `name`, `slug` unique, `description` text (Markdown), `price` int (Rupiah, non-negative), `stock` int (non-negative), `categoryId` nullable FK → `categories.id` on delete set null, `isFeatured` bool default false, `isActive` bool default true, `sortOrder` int default 0, timestamps, `deletedAt` nullable. Indexes: `(isActive, deletedAt)`, `(isFeatured, deletedAt)`, `(categoryId)`, `(deletedAt, sortOrder)`.
    - `productImages`: `productId` FK cascade, `storageKey` varchar(255), `width` int, `height` int, `alt` varchar(255), `sortOrder` int, `isPrimary` bool default false. Index `(productId, sortOrder)`.
    - `banners`: `title`, `subtitle` nullable, `imageKey` nullable, `ctaLabel` nullable, `ctaHref` nullable, `isActive` bool default true, `sortOrder` int, timestamps.
    - `pages`: `slug` unique (values `tentang`, `cara-pesan`, `kontak`), `title`, `bodyHtml` text (rich text from CKEditor, sanitised with DOMPurify on write), timestamps.
    - `orderSteps`: `title`, `description` text, `sortOrder` int, `isActive` bool default true.
    - `socialLinks`: `platform` varchar(50), `label`, `url` varchar(500), `sortOrder` int, `isActive` bool default true.
    - `siteSettings`: singleton row with `id` varchar(36) default `"singleton"`; `brandName`, `tagline`, `logoKey` nullable, `waNumber` varchar(20), `waMessageTemplate` text, `addressLine` text, `mapsEmbedUrl` varchar(1000) nullable, `email` nullable, `phoneDisplay` nullable, `seoTitle`, `seoDescription`, timestamps.
    - `auditLog`: `actorUserId` nullable, `actorEmail` nullable, `action` varchar(100), `entityType` varchar(50), `entityId` nullable, `beforeJson` json nullable, `afterJson` json nullable, `ipAddress` nullable, `userAgent` nullable, `createdAt`. Index `(entityType, entityId)`, `(createdAt)`.
    Export every table and its `$inferSelect` / `$inferInsert` types.
  - **Must NOT do**: Do not use `serial`/auto-increment ids. Do not use MySQL `enum` for `role` beyond `mysqlEnum(["user","admin"])`. Do not add tables for carts, orders, payments, comments, or a contact inbox. Do not add `ON DELETE CASCADE` on `products.categoryId` (use `set null`).
  - **Closes**: GAP-2, GAP-4, GAP-16
  - **Parallelization**: After T2. Blocks T5, T6, and all of W1/W2.
  - **References (executor has NO interview context)**: orm.drizzle.team/docs/sql-schema-declaration; orm.drizzle.team/docs/indexes-constraints; better-auth.com/docs/concepts/database (exact column names for `user`, `session`, `account`, `verification`, `twoFactor`); better-auth.com/docs/concepts/rate-limit (the `rateLimit` table shape: `key`, `count`, `lastRequest`).
  - **Acceptance criteria (agent-executable)**: `npx tsc --noEmit` exits 0. `npm run db:generate` produces SQL containing all 16 `CREATE TABLE` statements and the string `utf8mb4_0900_ai_ci`. `cat drizzle/*.sql | grep -c "CREATE TABLE"` returns at least 16 (use `cat | grep -c` rather than `grep -c file glob`, which prints a per-file count and can silently pass on a single matching file).
  - **QA scenarios**: Happy: `npm run db:generate > .omo/evidence/t04-schema/generate.log 2>&1` and inspect the SQL; record the table list with `grep -oE "CREATE TABLE \`[a-zA-Z]+\`" drizzle/*.sql | sort > .omo/evidence/t04-schema/tables.txt`. Failure: temporarily change `products.slug` to non-unique, run `db:generate`, assert the regenerated SQL lacks `UNIQUE` on that column, then revert.
  - **Commit**: `feat(db): define full schema for cms, auth, and audit log`
  - **Recommended task executor category**: unspecified-high

- [x] 5. Build a migration pipeline that runs as an explicit pre-start step
  - **What to do**: `npm run db:generate` writes SQL into `drizzle/`. Create `scripts/migrate.mjs` that loads `.env` via `dotenv/config`, creates a `mysql2` pool from `DATABASE_URL`, and calls `migrate(db, { migrationsFolder: "./drizzle" })` from `drizzle-orm/mysql2/migrator`, then closes the pool. It must log each applied migration tag and exit non-zero on failure. Add `dotenv` and `tsx` as devDependencies. Document in `README.md` the exact order: `db:generate` (dev only, produces SQL) → `db:migrate` (every environment) → `db:seed` (first boot only).
  - **Must NOT do**: Do not run migrations automatically at application import or inside `next build`. Do not use `drizzle-kit push` in production. Do not make the migration script idempotent by catching errors — the migrator tracks applied tags in `__drizzle_migrations` and must be allowed to fail loudly.
  - **Closes**: GAP-1, GAP-11
  - **Parallelization**: After T4. Blocks T6.
  - **References (executor has NO interview context)**: orm.drizzle.team/docs/migrations; orm.drizzle.team/docs/drizzle-kit-migrate; orm.drizzle.team/docs/get-started-mysql.
  - **Acceptance criteria (agent-executable)**: With a fresh database, `npm run db:migrate` exits 0 and creates 16 tables plus `__drizzle_migrations`. Running it a second time exits 0 and applies zero new migrations. `mysql -e "SHOW TABLES"` lists every table from T4.
  - **QA scenarios**: Happy: `npm run db:migrate > .omo/evidence/t05-migrate/first.log 2>&1; npm run db:migrate > .omo/evidence/t05-migrate/second.log 2>&1` and assert the second log contains no `applying` line. Failure: point `DATABASE_URL` at a stopped MySQL and assert non-zero exit with a connection error in `.omo/evidence/t05-migrate/fail.log`.
  - **Commit**: `feat(db): add explicit migration runner for container startup`
  - **Recommended task executor category**: unspecified-low

- [x] 6. Write an idempotent seed that creates the admin, settings, pages, and sample catalog
  - **What to do**: Create `scripts/seed.ts` run by `tsx`. It must, in this order and all inside a single `db.transaction`:
    1. Create the admin user **through the admin plugin's server API** — `auth.api.createUser({ body: { email, password, name, role: "admin" } })` — because `emailAndPassword.disableSignUp: true` blocks `signUpEmail`. Read `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` from env; throw if missing in production.
    2. Insert `siteSettings` singleton with `brandName` from `SEED_BRAND_NAME` (default `Reevene`), `waNumber` `628000000000`, and this exact `waMessageTemplate`: `Halo {brand}, saya mau pesan:\n\n*{product}*\nHarga: {price}\nLink: {url}\n\nApakah stok masih tersedia?`
    3. Insert the three `pages` rows (`tentang`, `cara-pesan`, `kontak`) with Indonesian placeholder Markdown.
    4. Insert 4 `orderSteps` in Indonesian.
    5. Insert 3 `socialLinks` (Instagram, TikTok, WhatsApp) with placeholder URLs.
    6. Insert 3 `categories` and 6 sample `products` (one with `stock: 0`, two with `isFeatured: true`) — no images, so the graceful-empty path is exercised.
    Every insert uses `onDuplicateKeyUpdate` on its unique key (`slug`, `id`, or `email`) so a second run changes nothing. Log a per-entity created/updated/skipped count.
  - **Must NOT do**: Do not hardcode a production password in the repository. Do not insert fake image keys pointing at files that do not exist. Do not delete existing rows on re-run.
  - **Closes**: GAP-4, GAP-5, GAP-9
  - **Parallelization**: After T5 and after T8 exists (the admin API needs the Better Auth instance) — so run this task at the end of W1 if T8 is not ready; the schema inserts can land first.
  - **References (executor has NO interview context)**: better-auth.com/docs/plugins/admin (`createUser` server API, `role`); better-auth.com/docs/reference/options (`emailAndPassword.disableSignUp`); orm.drizzle.team/docs/insert (`onDuplicateKeyUpdate`).
  - **Acceptance criteria (agent-executable)**: `npm run db:seed` exits 0. A second run exits 0 and reports 0 created / 0 updated. `SELECT COUNT(*) FROM user WHERE role='admin'` is 1. `SELECT COUNT(*) FROM products` is 6. `SELECT waNumber FROM siteSettings` is `628000000000`.
  - **QA scenarios**: Happy: two consecutive `npm run db:seed` runs captured in `.omo/evidence/t06-seed/run1.log` and `run2.log`, with run2 showing zero writes. Failure: unset `SEED_ADMIN_EMAIL` and assert a clear thrown error in `.omo/evidence/t06-seed/fail.log` rather than a silent partial seed.
  - **Commit**: `feat(db): add idempotent seed for admin, settings, pages, and sample catalog`
  - **Recommended task executor category**: unspecified-high

- [x] 7. Add shared Zod schemas, Rupiah/slug helpers, and the Vitest baseline
  - **What to do**: `npm install zod && npm install -D vitest @vitest/coverage-v8`. Create `vitest.config.ts` with `environment: "node"`, `include: ["src/**/*.test.ts"]`, alias `@` → `./src`. Create `src/lib/format.ts` exporting `formatRupiah(value: number): string` (returns `Rp 1.234.567` using `Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 })` then normalizing the non-breaking space to a regular space) and `formatDateId(date: Date): string`. Create `src/lib/slug.ts` exporting `slugify(input: string): string` (lowercase, NFKD, strip diacritics, non-alphanumerics → `-`, collapse dashes, trim dashes, max 80 chars) and `ensureUniqueSlug(base, exists: (s: string) => Promise<boolean>)`. Create `src/lib/validation/` with one module per entity: `product.ts`, `category.ts`, `banner.ts`, `page.ts`, `orderStep.ts`, `socialLink.ts`, `siteSettings.ts`, `auth.ts`. Each exports a Zod object schema plus its inferred type. Product schema: `name` 1–120, `slug` regex `^[a-z0-9]+(?:-[a-z0-9]+)*$`, `description` max 10000, `price` int 0–1_000_000_000, `stock` int 0–1_000_000, `categoryId` uuid-or-null, `isFeatured`/`isActive` bool, `sortOrder` int 0–9999. Site settings schema must validate `waNumber` with `/^[1-9]\d{7,14}$/` and `waMessageTemplate` max 1000 and containing at least `{product}`. Write unit tests for `formatRupiah` (0, 1500, 1234567, 1000000000), `slugify` (spaces, accents, punctuation, long input, emoji), and each schema's rejection cases.
  - **Must NOT do**: Do not put React components in these modules. Do not use `z.string().email()` for the admin email if a stricter parse is needed — use `z.email()` if the installed Zod major provides it; otherwise `z.string().email()`. Do not duplicate validation rules inside Server Actions (import these schemas).
  - **Closes**: GAP-2, GAP-8
  - **Parallelization**: After T1; parallel with T2–T4.
  - **References (executor has NO interview context)**: zod.dev (object, refine, transform); developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat (id-ID currency formatting); vitest.dev/config.
  - **Acceptance criteria (agent-executable)**: `npm run test -- --run` exits 0 with at least 20 assertions. `formatRupiah(1234567)` returns `Rp 1.234.567`. `slugify("Café Crème!  ")` returns `cafe-creme`. The site-settings schema rejects `waNumber: "0812"` and rejects a template without `{product}`.
  - **QA scenarios**: Happy: `npm run test -- --run > .omo/evidence/t07-validation/unit.log 2>&1`. Failure: add a test asserting `formatRupiah(-1)` throws or returns a defined fallback, watch it fail first, then implement the chosen behavior and record `.omo/evidence/t07-validation/red-green.log`.
  - **Commit**: `feat(lib): add zod schemas, rupiah and slug helpers with vitest baseline`
  - **Recommended task executor category**: unspecified-low

### W1 — Authentication, sessions, and media plumbing

- [x] 8. Configure Better Auth with mandatory 2FA, disabled signup, and database-backed rate limiting
  - **What to do**: `npm install better-auth`. Create `src/lib/auth.ts` exporting `auth = betterAuth({...})` and `type Session = typeof auth.$Infer.Session`. Required configuration, all of it:
    - `database: drizzleAdapter(db, { provider: "mysql", schema })`.
    - `secret: env.BETTER_AUTH_SECRET`, `baseURL: env.BETTER_AUTH_URL`, `trustedOrigins: [env.APP_URL]`.
    - `emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12, requireEmailVerification: false }`.
    - `session: { expiresIn: 60 * 60 * 8, updateAge: 60 * 15, cookieCache: { enabled: true, maxAge: 60 * 5 } }`.
    - `advanced: { useSecureCookies: process.env.NODE_ENV === "production", defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" }, ipAddress: { ipAddressHeaders: ["x-forwarded-for", "cf-connecting-ip"] } }`.
    - `rateLimit: { enabled: true, storage: "database", modelName: "rateLimit", window: 60, max: 60, customRules: { "/sign-in/email": { window: 60, max: 5 }, "/two-factor/verify-totp": { window: 60, max: 5 }, "/two-factor/verify-backup-code": { window: 300, max: 5 }, "/two-factor/enable": { window: 60, max: 3 }, "/change-password": { window: 60, max: 3 } } }`.
    - `plugins: [admin({ defaultRole: "user", adminRoles: ["admin"] }), twoFactor({ issuer: "Reevene Admin", totpOptions: { period: 30, digits: 6 }, backupCodeOptions: { storeBackupCodes: "encrypted", amount: 10 } })]`.
    **Do not** declare `user.additionalFields.twoFactorEnabled` — the twoFactor plugin owns that column and declares it itself. Declaring it again makes the Drizzle adapter emit a duplicate field and the schema/migration drift. The column exists in T4's hand-written table precisely because the plugin expects it; the plugin is the single source of truth for its type.
    Add `src/lib/auth-client.ts` exporting `authClient = createAuthClient({ plugins: [adminClient(), twoFactorClient({ twoFactorPage: "/admin/2fa" })] })`.
  - **Must NOT do**: Do not leave `rateLimit.storage` at its memory default (it is lost on restart and per-process only). Do not enable social providers, magic links, or passkeys. Do not set `disableSignUp: false`. Do not expose the TOTP secret to any client component other than the one-time setup page.
  - **Closes**: GAP-5
  - **Parallelization**: After T4 and T2. Blocks T9–T15.
  - **References (executor has NO interview context)**: better-auth.com/docs/installation; better-auth.com/docs/adapters/drizzle (`provider: "mysql"`); better-auth.com/docs/reference/options (session, advanced cookie attributes, `disableSignUp`); better-auth.com/docs/concepts/rate-limit (memory default is per-process; `storage: "database"` with `modelName`); better-auth.com/docs/plugins/admin (`adminRoles`, `defaultRole`); better-auth.com/docs/plugins/2fa (`twoFactor`, `backupCodeOptions.storeBackupCodes`).
  - **Acceptance criteria (agent-executable)**: `npx tsc --noEmit` exits 0. After T9, `curl -s -X POST $APP_URL/api/auth/sign-up/email -H 'content-type: application/json' -d '{"email":"x@y.z","password":"averylongpassword","name":"x"}'` returns a 4xx (signup disabled), not a created user. `SELECT COUNT(*) FROM user` stays unchanged after that call.
  - **QA scenarios**: Happy: sign-in via `curl` with the seeded admin returns a `set-cookie` containing `better-auth.session_token` with `HttpOnly` and `SameSite=Lax` — capture headers in `.omo/evidence/t08-auth/signin-headers.txt`. Failure: 6 rapid sign-in attempts with a wrong password produce a 429 on the 6th, captured in `.omo/evidence/t08-auth/ratelimit.log`; then restart the app container and confirm the 429 persists (proving database storage).
  - **Commit**: `feat(auth): configure better-auth with mandatory totp and database rate limiting`
  - **Recommended task executor category**: deep-high

- [x] 9. Mount the Better Auth route handler
  - **What to do**: Create `src/app/api/auth/[...all]/route.ts` with `export const { GET, POST } = toNextJsHandler(auth)` imported from `better-auth/next-js`. Add `export const runtime = "nodejs"` and `export const dynamic = "force-dynamic"`.
  - **Must NOT do**: Do not add custom logic, logging of request bodies, or a catch-all proxy. Do not place this under `(public)` or `(admin)` route groups.
  - **Closes**: GAP-5
  - **Parallelization**: After T8.
  - **References (executor has NO interview context)**: better-auth.com/docs/integrations/next (`toNextJsHandler`).
  - **Acceptance criteria (agent-executable)**: `curl -s -o /dev/null -w "%{http_code}" $APP_URL/api/auth/ok` returns 200. `npm run build` shows the route as dynamic.
  - **QA scenarios**: Happy: capture the 200 in `.omo/evidence/t09-authroute/ok.txt`. Failure: POST to `/api/auth/sign-in/email` with a malformed JSON body and assert a 400 JSON error, not a 500 HTML page — `.omo/evidence/t09-authroute/malformed.txt`.
  - **Commit**: `feat(auth): mount better-auth route handler`
  - **Recommended task executor category**: quick

- [x] 10. Add `proxy.ts` as a coarse gate for `/admin/*`
  - **What to do**: Create `src/proxy.ts` (Next 16 replaced `middleware.ts` with `proxy.ts`) exporting `export default async function proxy(request: NextRequest)` and `export const config = { matcher: ["/admin/:path*"] }`. Behavior: do a **cookie-presence check only** — read `request.cookies.get("better-auth.session_token")` (and the `__Secure-` prefixed variant in production) and redirect to `/admin/login?next=<encoded path>` when absent and the path is not `/admin/login`, `/admin/2fa`, or `/admin/2fa/setup`. If the cookie is present and the path is `/admin/login`, redirect to `/admin`. **Do not call `auth.api.getSession()` here**: the proxy runs on every matched request including client-side prefetches, so a session lookup would add a database round-trip per navigation and would also need the full Better Auth instance (which pulls the DB driver into the proxy bundle). Real session validation and role checks happen in `requireAdmin()` inside the layouts and actions (T11), which is the actual authorization boundary. This file is a fast, optimistic redirect only.
  - **Must NOT do**: Do not create `middleware.ts` (it is dead in Next 16 and will silently not run). Do not set `export const runtime` (Node-only; it throws in `proxy`). Do not treat this file as the authorization boundary. Do not call `getSession()` or any DB query here. Do not match `/api`, static assets, or `/media`.
  - **Closes**: GAP-5
  - **Parallelization**: After T8. Parallel with T11 (different files).
  - **References (executor has NO interview context)**: nextjs.org/blog/next-16 (`middleware.ts` → `proxy.ts`, exported `proxy`, Node runtime only); nextjs.org/docs/app/api-reference/file-conventions/proxy; nextjs.org/docs/app/guides/authentication (proxy is an optimistic check, not the authorization boundary).
  - **Acceptance criteria (agent-executable)**: `curl -s -o /dev/null -w "%{http_code} %{redirect_url}" $APP_URL/admin` returns `307` with a redirect to `/admin/login`. `ls src/middleware.ts` fails. `grep -q "export default async function proxy" src/proxy.ts` succeeds.
  - **QA scenarios**: Happy: the redirect capture above in `.omo/evidence/t10-proxy/redirect.txt`. Failure: with a valid session cookie, request `/admin` and assert a 200 rather than a redirect loop — `.omo/evidence/t10-proxy/authenticated.txt`.
  - **Commit**: `feat(auth): add proxy.ts coarse gate for admin routes`
  - **Recommended task executor category**: unspecified-low

- [x] 11. Implement `requireAdmin()` and the admin layout guard, including forced 2FA enrollment
  - **What to do**: Create `src/lib/session.ts` exporting `getSession()` (returns `auth.api.getSession({ headers: await headers() })`) and `requireAdmin(opts: { allowUnenrolled?: boolean } = {})` which: throws `redirect("/admin/login")` when there is no session; throws `redirect("/admin")` with a 403 page when `session.user.role !== "admin"`; throws `redirect("/admin/2fa")` when the user has a verified 2FA session but the current request is not a completed challenge; and — only when `allowUnenrolled` is **not** true — throws `redirect("/admin/2fa/setup")` when `session.user.twoFactorEnabled === false`.
    **Route-group layout split (this is what prevents the redirect loop).** Put the 2FA pages in their own group so they are NOT under the guarded shell:
    - `src/app/(admin-auth)/admin/2fa/setup/page.tsx` and `src/app/(admin-auth)/admin/2fa/page.tsx`, guarded by a layout at `src/app/(admin-auth)/admin/layout.tsx` that calls `requireAdmin({ allowUnenrolled: true })` — it requires a valid session and the `admin` role but does **not** require 2FA to be enrolled.
    - `src/app/(admin)/admin/**` (dashboard, produk, kategori, banner, halaman, langkah-pesan, sosial, media, sampah, audit, pengaturan, akun) guarded by `src/app/(admin)/admin/layout.tsx` that calls `requireAdmin()` with no options — so any admin who has not enrolled is bounced to `/admin/2fa/setup`, which lives outside this layout and therefore does not bounce back.
    - `src/app/(admin-auth)/admin/login/page.tsx` with its own minimal layout that performs no session check.
    Both admin layouts export `metadata: { robots: { index: false, follow: false } }`. `requireAdmin` must be called again inside every Server Action (T37 verifies this) — the layout guard is for rendering, not for authorization of mutations.
  - **Must NOT do**: Do not put `/admin/2fa/setup` or `/admin/2fa` under the `(admin)` group — that creates an infinite redirect because the guarded layout sends an unenrolled admin to a page that the same layout refuses to render. Do not implement the exemption as a path check inside one layout (a layout cannot reliably read the current pathname in a Server Component, and `headers()` does not carry it). Do not accept a `userId` or `role` argument from a caller. Do not cache the session across requests.
  - **Closes**: GAP-5, GAP-8
  - **Parallelization**: After T10. Blocks T12–T15 and every W2/W3 action.
  - **References (executor has NO interview context)**: nextjs.org/docs/app/api-reference/directives/use-server ("always re-check authentication and authorization inside the action"); nextjs.org/docs/app/guides/authentication (Data Access Layer pattern); nextjs.org/docs/app/api-reference/file-conventions/route-groups (route groups do not affect the URL, so two layouts can serve `/admin/*`); nextjs.org/docs/app/api-reference/functions/redirect.
  - **Acceptance criteria (agent-executable)**: A unit test asserts `requireAdmin()` throws a redirect for: no session, `role: "user"`. With `allowUnenrolled: true` and `twoFactorEnabled === false` it does **not** throw. `/admin` with a `user`-role session renders the 403 page, not the dashboard. `/admin/2fa/setup` renders for an authenticated admin with `twoFactorEnabled === false` and returns 200 (not a redirect chain — assert `curl` shows a single 200 with no `location` header).
  - **QA scenarios**: Happy: log in as the seeded admin, hit `/admin` before enrolling 2FA, and assert the browser lands on `/admin/2fa/setup` and **stays** there — screenshot `.omo/evidence/t11-guard/forced-2fa.png` plus `curl -s -o /dev/null -w "%{http_code}" -b <cookie> $APP_URL/admin/2fa/setup` showing 200. Failure: forge a cookie value and assert a redirect to login, not a 500 — `.omo/evidence/t11-guard/forged-cookie.txt`.
  - **Commit**: `feat(auth): add requireAdmin guard and split admin layouts to avoid 2fa redirect loop`
  - **Recommended task executor category**: deep-high

- [x] 12. Build the admin login page with enumeration-safe error handling
  - **What to do**: Create `src/app/(admin-auth)/admin/login/page.tsx` (Server Component shell, in the `(admin-auth)` group from T11 so no session guard wraps it) and `src/components/admin/login-form.tsx` (Client Component). Fields: email, password, submit. On submit call `authClient.signIn.email({ email, password })`. On success: if the response indicates a 2FA requirement, `router.push("/admin/2fa")`; otherwise `router.push(next ?? "/admin")`. On failure, always render the single message `Email atau password salah.` regardless of the underlying cause, and never reveal whether the email exists. Add a link `Lupa password? Hubungi developer.` (there is no self-service reset by design). Disable the submit button while pending and show a spinner. Include `autocomplete="email"` and `autocomplete="current-password"`.
  - **Must NOT do**: Do not differentiate "user not found" from "wrong password". Do not log the password or the full request body. Do not add a registration link. Do not implement a password-reset flow.
  - **Closes**: GAP-5
  - **Parallelization**: After T11. Parallel with T13.
  - **References (executor has NO interview context)**: better-auth.com/docs/authentication/email-password; better-auth.com/docs/plugins/2fa (`twoFactorRedirect`); OWASP Authentication Cheat Sheet (uniform failure messages).
  - **Acceptance criteria (agent-executable)**: Playwright test: wrong password shows exactly `Email atau password salah.`; a non-existent email shows the identical string; both leave the URL at `/admin/login`. Correct credentials with 2FA enrolled land on `/admin/2fa`.
  - **QA scenarios**: Happy: `.omo/evidence/t12-login/success.png` after a correct login. Failure: `.omo/evidence/t12-login/enumeration.txt` capturing both error texts side by side and asserting byte equality.
  - **Commit**: `feat(auth): add admin login page with enumeration-safe errors`
  - **Recommended task executor category**: visual-engineering

- [x] 13. Implement TOTP enrollment with a locally rendered QR and one-time backup codes
  - **What to do**: `npm install react-qr-code`. Create `src/app/(admin-auth)/admin/2fa/setup/page.tsx` (Client Component — it lives in the `(admin-auth)` group from T11, so the guarded shell does not wrap it and no redirect loop can occur). On mount call `authClient.twoFactor.enable({ password })` — require the current password in a field before enabling, so a hijacked session cannot silently enroll an attacker's authenticator. Render the returned `totpURI` as a QR with `react-qr-code` **locally** (never send the URI to a third-party QR service, it contains the secret). Show the secret in text as a manual-entry fallback. Then show the 10 `backupCodes` exactly once with a `Download .txt` button and a mandatory `Saya sudah menyimpan kode ini` checkbox. Then a 6-digit input calling `authClient.twoFactor.verifyTotp({ code })`; on success `router.push("/admin")`. Enrollment is not complete until a TOTP code verifies — reflect that in the copy.
    **Testability requirement:** add `data-testid="totp-secret"` to the manual-entry secret element so the Playwright spec in T47 can read the base32 secret and generate codes with `otplib`. This is safe: the secret is already displayed to the authenticated admin on this one page by design, and the element is only rendered during enrollment. Do **not** persist it anywhere else.
  - **Must NOT do**: Do not render the QR via an external image API. Do not store the secret or backup codes in `localStorage`, in a cookie, or in the audit log. Do not allow skipping enrollment to reach the dashboard. Do not place this file under `src/app/(admin)/` (see T11).
  - **Closes**: GAP-5
  - **Parallelization**: After T11. Parallel with T12.
  - **References (executor has NO interview context)**: better-auth.com/docs/plugins/2fa (`enable()` returns `{ method: "totp", totpURI, backupCodes }`; `twoFactorEnabled` stays false until a code verifies; `storeBackupCodes: "encrypted"`); github.com/rosskhanas/react-qr-code; nextjs.org/docs/app/api-reference/file-conventions/route-groups.
  - **Acceptance criteria (agent-executable)**: Playwright: a fresh admin is redirected to `/admin/2fa/setup`, the page returns 200 and does not redirect again, completes enrollment with a TOTP code generated from the `data-testid="totp-secret"` value via `otplib`, sees 10 backup codes once, and reaches `/admin`. Reloading `/admin/2fa/setup` after enrollment redirects away. `SELECT twoFactorEnabled FROM user` is `1`.
  - **QA scenarios**: Happy: `.omo/evidence/t13-totp/enroll.png` plus a DB query output showing `twoFactorEnabled = 1`. Failure: submit a wrong 6-digit code and assert the page shows an error and does not navigate — `.omo/evidence/t13-totp/wrong-code.png`.
  - **Commit**: `feat(auth): add totp enrollment with local qr and one-time backup codes`
  - **Recommended task executor category**: deep-low

- [x] 14. Implement the TOTP challenge page with trust-device support
  - **What to do**: Create `src/app/(admin-auth)/admin/2fa/page.tsx` (Client Component — same unguarded-shell group as T13). Two modes: a 6-digit TOTP input (`authClient.twoFactor.verifyTotp`) and a backup-code input (`authClient.twoFactor.verifyBackupCode`). Include a `Percayai perangkat ini selama 30 hari` checkbox that passes `trustDevice: true`. Show the remaining attempts implicitly by surfacing the 429 message from T8's rate limit as `Terlalu banyak percobaan. Coba lagi nanti.` On success `router.push("/admin")`.
  - **Must NOT do**: Do not extend the trust window beyond 30 days. Do not reveal how many backup codes remain. Do not allow a TOTP code to be reused (the library handles the window; do not add a client-side bypass).
  - **Closes**: GAP-5
  - **Parallelization**: After T13.
  - **References (executor has NO interview context)**: better-auth.com/docs/plugins/2fa (`twoFactorRedirect`, `trustDevice`, `verifyBackupCode`); better-auth.com/docs/concepts/rate-limit (429 surface).
  - **Acceptance criteria (agent-executable)**: Playwright: after password login the user lands on `/admin/2fa`, a correct code reaches `/admin`, and with the trust checkbox a second login skips the challenge. A wrong code five times in a minute yields the rate-limit message.
  - **QA scenarios**: Happy: `.omo/evidence/t14-challenge/success.png`. Failure: `.omo/evidence/t14-challenge/ratelimit.png` after the 6th rapid attempt.
  - **Commit**: `feat(auth): add totp challenge with 30-day trusted devices`
  - **Recommended task executor category**: visual-engineering

- [x] 15. Build the account-security page: change password, revoke sessions, reset 2FA
  - **What to do**: Create `src/app/(admin)/admin/akun/page.tsx` with three Server Actions in `src/app/actions/account.ts`, each starting with `await requireAdmin()` and each parsing input with a Zod schema from `src/lib/validation/auth.ts`:
    1. `changePassword` — requires current password, new password min 12 chars, confirmation match; calls `auth.api.changePassword`; on success revokes all other sessions.
    2. `revokeAllSessions` — calls `auth.api.revokeUserSessions({ body: { userId } })` using the **session-derived** userId; then redirects to `/admin/login`.
    3. `resetTwoFactor` — requires the current password, calls the two-factor plugin's disable path, sets `twoFactorEnabled = 0`, and revokes all sessions so the next login re-enrolls. Show a warning that this removes the current authenticator.
    Every action writes an audit entry via T18's `recordAudit()`.
  - **Must NOT do**: Do not accept a `userId` from the form (use the session). Do not allow a password change without the current password. Do not log passwords or TOTP secrets in the audit snapshot.
  - **Closes**: GAP-12, GAP-5
  - **Parallelization**: After T11 and T18 (audit helper); T18 is in W2, so either land T15 without audit and add the calls in T18's sweep, or move T18 earlier — prefer creating `src/lib/audit.ts` as part of this task if T18 has not landed.
  - **References (executor has NO interview context)**: better-auth.com/docs/plugins/admin (`revokeUserSessions`); better-auth.com/docs/concepts/session-management; better-auth.com/docs/plugins/2fa (disable flow).
  - **Acceptance criteria (agent-executable)**: Playwright: change password with a wrong current password fails and shows an error; with the correct one, the old password no longer logs in and the new one does. Revoking sessions logs the user out on reload. Resetting 2FA forces `/admin/2fa/setup` on the next login.
  - **QA scenarios**: Happy: `.omo/evidence/t15-account/change-password.png`. Failure: `.omo/evidence/t15-account/wrong-current.txt` showing the rejected attempt and that the password is unchanged (sign in still works with the old one).
  - **Commit**: `feat(auth): add account security page for password, sessions, and 2fa reset`
  - **Recommended task executor category**: deep-low

- [x] 16. Implement media storage and the `/media/[...key]` route handler
  - **What to do**: Create `src/lib/media.ts` with: `resolveMediaPath(key: string): string` that validates `key` against `/^[a-z0-9]{2}\/[a-z0-9-]{36}(?:-[a-z0-9]+)?\.webp$/` and joins it under `env.MEDIA_ROOT` with `path.resolve`, then asserts the resolved path still starts with `MEDIA_ROOT` (defense against `..`); `writeMedia(key, buffer)` that `mkdir -p`s the two-char shard directory and writes atomically (write to `<key>.tmp` then `rename`); `readMedia(key)` returning a `Buffer`; `deleteMedia(key)` that ignores `ENOENT`; `mediaUrl(key)` returning `/media/<key>`. Create `src/app/media/[...key]/route.ts` exporting `GET` that validates the key with the same regex, reads the file, and responds with `Content-Type: image/webp`, `Cache-Control: public, max-age=31536000, immutable`, `X-Content-Type-Options: nosniff`, and `Content-Disposition: inline`. Return 404 for an invalid or missing key — never a 500 and never a directory listing.
  - **Must NOT do**: Do not serve files from `public/`. Do not accept an absolute path or any key containing `..`, a backslash, or a NUL byte. Do not add `Content-Security-Policy` on this route beyond what T36 sets globally. Do not stream without a `Content-Length`.
  - **Closes**: GAP-7, GAP-13
  - **Parallelization**: After T2. Parallel with T8–T15.
  - **References (executor has NO interview context)**: vercel.com/kb/guide/how-to-upload-and-store-files-with-vercel (runtime-written files are not served; write outside the app tree); nextjs.org/docs/app/api-reference/file-conventions/route (route handlers); OWASP File Upload Cheat Sheet (path traversal, filename validation).
  - **Acceptance criteria (agent-executable)**: Unit tests assert `resolveMediaPath("ab/../../etc/passwd")` throws, `resolveMediaPath("ab/xyz.webp")` throws, and a valid key resolves under `MEDIA_ROOT`. A `curl -sI $APP_URL/media/ab/<valid-uuid>.webp` returns 200 with `cache-control: public, max-age=31536000, immutable` and `x-content-type-options: nosniff`. `curl -s -o /dev/null -w "%{http_code}" "$APP_URL/media/ab/..%2f..%2fetc%2fpasswd"` returns 404.
  - **QA scenarios**: Happy: write a 1×1 WebP via `writeMedia` then `curl` it, capturing headers in `.omo/evidence/t16-media/serve.txt`. Failure: request a traversal key and a missing key, asserting 404 for both in `.omo/evidence/t16-media/traversal.txt`.
  - **Commit**: `feat(media): add hardened storage helpers and media route handler`
  - **Recommended task executor category**: deep-low

### W2 — CMS core

- [x] 17. Build the hardened upload pipeline (magic bytes → caps → sharp re-encode → variants)
  - **What to do**: `npm install sharp file-type`. Create `src/lib/upload.ts` exporting `async function processUpload(file: File, opts: { maxBytes?: number; maxDimension?: number } = {}): Promise<ProcessedImage>` where `ProcessedImage = { keyLarge: string; keySmall: string; width: number; height: number }`. Steps, in this exact order:
    1. Reject when `file.size > 5 * 1024 * 1024` **before** reading the buffer (return a typed `UploadError("TOO_LARGE")`).
    2. `const buf = Buffer.from(await file.arrayBuffer())`.
    3. `const sniffed = await fileTypeFromBuffer(buf)`; reject when `sniffed` is undefined or `!["image/jpeg","image/png","image/webp"].includes(sniffed.mime)` → `UploadError("BAD_TYPE")`. **Never** consult `file.type` or the filename extension.
    4. `const meta = await sharp(buf).metadata()`; reject when `!meta.width || !meta.height` or either exceeds 6000 px → `UploadError("TOO_LARGE_DIMENSIONS")`.
    5. `const base = crypto.randomUUID()`; shard = `base.slice(0, 2)`.
    6. Large variant: `sharp(buf).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer()` → `writeMedia(`${shard}/${base}.webp`, out)`.
    7. Small variant: same source `.resize({ width: 640, withoutEnlargement: true }).webp({ quality: 80 })` → `writeMedia(`${shard}/${base}-sm.webp`, out)`.
    8. Read back the large variant's metadata to report the stored `width`/`height`.
    `.rotate()` with no argument applies EXIF orientation, and WebP output drops EXIF/metadata automatically — that is the payload-stripping step, so do not skip it. On any thrown error after a file was written, delete both written keys before rethrowing so no orphan remains.
  - **Must NOT do**: Do not trust `file.type`, `file.name`, or the extension. Do not allow SVG, GIF, AVIF, BMP, TIFF, or HEIC. Do not keep the original bytes on disk. Do not use `sharp`'s default output format (must be WebP). Do not raise the 5 MB / 6000 px caps.
  - **Closes**: GAP-7
  - **Parallelization**: After T16. Blocks T21 (gallery) and T26 (media library).
  - **References (executor has NO interview context)**: github.com/sindresorhus/file-type (`fileTypeFromBuffer`); sharp.pixelplumbing.com/api-resize (`withoutEnlargement`); sharp.pixelplumbing.com/api-output (webp quality); sharp.pixelplumbing.com/api-operation (`rotate` for EXIF); cadence.withremote.ai/blog/file-uploads-nextjs (magic-byte validation + re-encode rationale); OWASP File Upload Cheat Sheet.
  - **Acceptance criteria (agent-executable)**: Unit tests (with fixture buffers under `src/lib/__fixtures__/`) assert: a real PNG is accepted and produces two `.webp` keys; a `.txt` renamed to `.png` is rejected with `BAD_TYPE`; an SVG containing `<script>` is rejected with `BAD_TYPE`; a 6 MB buffer is rejected with `TOO_LARGE`; a 7000×10 PNG is rejected with `TOO_LARGE_DIMENSIONS`. `file-type` is called before `sharp` in the source (assert by grep order in the file).
  - **QA scenarios**: Happy: process a real JPEG and `curl` both resulting keys, capturing `.omo/evidence/t17-upload/happy.txt` with both 200s and `content-type: image/webp`. Failure: upload a polyglot file (valid JPEG header + appended PHP payload) and assert it is accepted but the stored bytes contain no `<?php` — `.omo/evidence/t17-upload/polyglot.txt` with a `grep -c "<?php"` of `0`.
  - **Commit**: `feat(upload): validate by magic bytes and re-encode to webp variants`
  - **Recommended task executor category**: deep-high

- [x] 18. Add the audit-log helper and wire it into every mutation
  - **What to do**: **This task lands `src/lib/audit.ts` before T15 needs it** — if T15 has already been executed, T15's actions must be edited here to add the `recordAudit` calls. Create `src/lib/audit.ts` exporting `async function recordAudit(entry: { action: string; entityType: string; entityId?: string; before?: unknown; after?: unknown }): Promise<void>`. It derives `actorUserId` and `actorEmail` from `await getSession()` (never from arguments), reads `ipAddress` from `x-forwarded-for` and `userAgent` from the request headers, and inserts into `auditLog`. It must **redact** any key matching `/password|secret|token|backupcode/i` in the before/after JSON before insert. It must never throw into the caller — wrap the insert in try/catch and log the failure. Provide `src/lib/audit-diff.ts` exporting `diffFields(before, after)` returning only changed keys, so snapshots stay small.
  - **Must NOT do**: Do not accept actor identity as a parameter. Do not store passwords, TOTP secrets, backup codes, or session tokens. Do not log the entire product list on a single-row edit. Do not make the audit insert block the user-facing response on failure.
  - **Closes**: GAP-8
  - **Parallelization**: After T4. **Execute this immediately after T15** (or immediately before it if the executor reorders W1) so that T15's three account actions can import `recordAudit` without a missing-module error. Every later mutation task (T20–T25) imports it directly.
  - **References (executor has NO interview context)**: OWASP Logging Cheat Sheet (what to log and what never to log); better-auth.com/docs/concepts/session-management (reading the current session server-side).
  - **Acceptance criteria (agent-executable)**: `src/lib/audit.ts` exists and exports `recordAudit`. A unit test asserts a `before` object containing `{ password: "x", name: "y" }` produces a stored snapshot without the `password` key. After any admin mutation in the app, `SELECT COUNT(*) FROM auditLog` increases by exactly 1 and `actorEmail` equals the signed-in admin's email. `grep -rn "recordAudit" src/app/actions` lists every mutation action.
  - **QA scenarios**: Happy: edit a product name and query the newest audit row, capturing `.omo/evidence/t18-audit/row.txt` with `beforeJson.name` and `afterJson.name`. Failure: force the insert to fail (temporarily point the helper at a non-existent table) and assert the admin action still succeeds — `.omo/evidence/t18-audit/non-blocking.txt`.
  - **Commit**: `feat(audit): add tamper-evident audit log helper with redaction`
  - **Recommended task executor category**: unspecified-low

- [x] 19. Build the admin shell: sidebar, header, breadcrumbs, toasts
  - **What to do**: Create `src/app/(admin)/admin/layout.tsx` shell plus `src/components/admin/{sidebar,header,breadcrumbs,toast}.tsx`. Sidebar sections in Indonesian: Dasbor (`/admin`), Katalog (Produk `/admin/produk`, Kategori `/admin/kategori`, Sampah `/admin/sampah`), Konten (Banner `/admin/banner`, Halaman `/admin/halaman/tentang`, Langkah Pesan `/admin/langkah-pesan`, Sosial `/admin/sosial`, Media `/admin/media`), Sistem (Pengaturan `/admin/pengaturan`, Audit `/admin/audit`, Akun `/admin/akun`). Header shows the brand name from `siteSettings`, the signed-in email, and a `Keluar` button calling a `signOut` Server Action that also redirects to `/admin/login`. Sidebar must be collapsible on mobile with a hamburger and must mark the active route with `aria-current="page"`. Include a persistent warning banner when `waNumber === "628000000000"` reading `Nomor WhatsApp masih placeholder — ganti di Pengaturan sebelum situs dipublikasikan.` Toasts: a client context with `success`/`error` variants, auto-dismiss after 4 s.
  - **Must NOT do**: Do not render the shell for `/admin/login`, `/admin/2fa`, or `/admin/2fa/setup` (those routes live in their own `(auth)` group or bypass the shell). Do not hardcode the brand name. Do not add a dark-mode toggle.
  - **Closes**: GAP-4, GAP-9
  - **Parallelization**: After T11. Parallel with T20.
  - **References (executor has NO interview context)**: nextjs.org/docs/app/api-reference/file-conventions/layout; nextjs.org/docs/app/api-reference/functions/use-pathname; WAI-ARIA Authoring Practices (navigation landmark, aria-current).
  - **Acceptance criteria (agent-executable)**: `/admin` renders the sidebar with all 12 links, `aria-current="page"` on Dasbor, and the placeholder warning banner when the seed value is unchanged. At 375 px width the sidebar is hidden behind a hamburger and opens on tap. `Keluar` returns to `/admin/login` and a reload of `/admin` redirects back to login.
  - **QA scenarios**: Happy: `.omo/evidence/t19-shell/desktop.png` and `.omo/evidence/t19-shell/mobile-open.png`. Failure: visit `/admin/produk` and assert no `undefined` string appears anywhere in the DOM — `.omo/evidence/t19-shell/no-undefined.txt` produced by `grep -c "undefined"` on the rendered HTML.
  - **Commit**: `feat(admin): add admin shell with sidebar, header, and toasts`
  - **Recommended task executor category**: visual-engineering

- [x] 20. Implement category CRUD
  - **What to do**: Create `src/app/actions/categories.ts` with `createCategory`, `updateCategory`, `deleteCategory`. Each begins with `await requireAdmin()`, parses input with `categorySchema`, and calls `recordAudit`. Slug is derived with `slugify(name)` and passed through `ensureUniqueSlug` against the `categories.slug` column. `deleteCategory` must refuse when products reference the category and return a typed `{ error: "CATEGORY_IN_USE", count }` so the UI can say `Kategori masih dipakai oleh N produk.` Create `src/app/(admin)/admin/kategori/page.tsx` (list with inline create) and `src/app/(admin)/admin/kategori/[id]/page.tsx` (edit form). After any mutation call `revalidatePath("/admin/kategori")`, `revalidatePath("/produk")`, and `revalidatePath("/")`.
  - **Must NOT do**: Do not use `ON DELETE CASCADE` for products when a category is deleted (the schema is `set null`, but the UI must block deletion while in use). Do not allow a duplicate slug — surface `Slug sudah dipakai.` Do not allow deleting the last category.
  - **Closes**: GAP-6, GAP-8
  - **Parallelization**: After T19. Parallel with T23.
  - **References (executor has NO interview context)**: nextjs.org/docs/app/api-reference/functions/revalidatePath; nextjs.org/docs/app/guides/forms (Server Actions + `useActionState`); nextjs.org/docs/app/api-reference/directives/use-server.
  - **Acceptance criteria (agent-executable)**: Playwright: create a category, see it in the list, edit its name (slug stays stable unless the name changes and the slug is free), attempt delete while a product uses it and see the in-use error, then delete a free one successfully. Duplicate slug attempt shows the slug error. `auditLog` gains one row per mutation.
  - **QA scenarios**: Happy: `.omo/evidence/t20-categories/crud.png`. Failure: create two categories named identically and assert the second is rejected with `Slug sudah dipakai.` — `.omo/evidence/t20-categories/duplicate.txt`.
  - **Commit**: `feat(admin): add category crud with in-use delete guard`
  - **Recommended task executor category**: unspecified-high

- [x] 21. Implement the product list and the create/edit form with gallery upload in one transaction
  - **What to do**: Create `src/app/actions/products.ts` with `createProduct`, `updateProduct`, `setPrimaryImage`, `deleteProductImage`, `reorderImages`. Each starts with `await requireAdmin()` and parses with `productSchema`. `createProduct` runs inside `db.transaction(async (tx) => { ... })`: insert the product, then for each uploaded file call `processUpload()` and insert `productImages` rows with `sortOrder` = index and `isPrimary` true for the first; if any upload throws, the whole transaction rolls back **and** the written files are deleted. `updateProduct` diffs the submitted image key list against the DB: deleted keys are removed from the DB inside the transaction and their files deleted **after** commit succeeds. Create `src/app/(admin)/admin/produk/page.tsx`: table with columns Foto, Nama, Kategori, Harga, Stok, Status, Aksi; a search box filtering by name; a category filter; a status filter (Aktif/Nonaktif/Habis); server-side pagination at 20 per page using `limit`/`offset` and a `COUNT(*)` for the total; sortable by name, price, stock, and updated date via a `?sort=` query param validated against an allowlist. Create `src/app/(admin)/admin/produk/baru/page.tsx` and `src/app/(admin)/admin/produk/[id]/page.tsx` sharing `src/components/admin/product-form.tsx` (Client Component) with: name, slug (auto-derived from name with a manual override toggle), category select, price input showing a live `formatRupiah` preview, stock input, Markdown description textarea with a preview tab, `isFeatured`/`isActive` switches, `sortOrder`, and a drag-to-reorder image gallery with a max of 8 files, per-image alt text, and a "jadikan utama" action. Show inline field errors returned from the action.
  - **Must NOT do**: Do not accept more than 8 images. Do not write files before the transaction commits in a way that leaves orphans on rollback. Do not allow `price` or `stock` to be negative or non-integer. Do not let the client set `deletedAt`. Do not fetch the whole table for client-side pagination.
  - **Closes**: GAP-2, GAP-6, GAP-8, GAP-16
  - **Parallelization**: After T17, T19, T20. Blocks T22, T29, T30, T31.
  - **References (executor has NO interview context)**: orm.drizzle.team/docs/transactions; nextjs.org/docs/app/api-reference/functions/revalidatePath; nextjs.org/docs/app/api-reference/functions/use-search-params (server-side pagination and filters); sharp.pixelplumbing.com (already used in T17).
  - **Acceptance criteria (agent-executable)**: Playwright: create a product with 3 images, land on the list, see it, open it for edit, change the price, reorder images so the third becomes primary, save, and confirm the public `/produk` reflects the new price and order on the next request. A product with `stock: 0` shows a Habis badge. Pagination shows 20 rows on page 1 and the remainder on page 2. Submitting `price: -5` returns a field error and writes nothing.
  - **QA scenarios**: Happy: `.omo/evidence/t21-products/create-with-gallery.png` plus a DB query showing 3 `productImages` rows with `sortOrder` 0,1,2. Failure: upload a valid image plus a `.txt` in the same submit and assert the product row is **not** created (transaction rolled back) and no orphan `.webp` file remains under `MEDIA_ROOT` — `.omo/evidence/t21-products/rollback.txt`.
  - **Commit**: `feat(admin): add product crud with transactional gallery upload`
  - **Recommended task executor category**: deep-high

- [x] 22. Add soft delete, the trash view, and restore
  - **What to do**: `deleteProduct` in `src/app/actions/products.ts` sets `deletedAt = new Date()` (never a hard `DELETE`) and writes an audit entry. `restoreProduct` clears `deletedAt`. `purgeProduct` (permanent) is only reachable from the trash view, requires a typed confirmation of the product name, deletes `productImages` rows and their files, and is the **only** place a hard delete is allowed. Create `src/app/(admin)/admin/sampah/page.tsx` listing products with `deletedAt IS NOT NULL`, showing the deletion time, with `Pulihkan` and `Hapus permanen` actions. Every public and admin list query must include `isNull(products.deletedAt)`.
  - **Must NOT do**: Do not hard-delete from the product list. Do not show trashed products anywhere public or in the normal admin list. Do not allow purge without the typed name confirmation.
  - **Closes**: GAP-6, GAP-16
  - **Parallelization**: After T21.
  - **References (executor has NO interview context)**: orm.drizzle.team/docs/select (`isNull`); OWASP (data retention and safe deletion).
  - **Acceptance criteria (agent-executable)**: Delete a product → it disappears from `/admin/produk` and `/produk` → it appears in `/admin/sampah` → restore brings it back to both. Purging requires the exact name; a wrong name keeps it. `SELECT COUNT(*) FROM products WHERE deletedAt IS NOT NULL` matches the trash count.
  - **QA scenarios**: Happy: `.omo/evidence/t22-trash/flow.png` (delete → trash → restore). Failure: attempt purge with a mismatched name and assert the row survives — `.omo/evidence/t22-trash/purge-guard.txt`.
  - **Commit**: `feat(admin): add soft delete, trash view, and restore`
  - **Recommended task executor category**: unspecified-low

- [x] 23. Implement banner, site settings, and social-link CRUD
  - **What to do**: Create `src/app/actions/settings.ts` (`updateSiteSettings`, `uploadLogo`), `src/app/actions/banners.ts` (`createBanner`, `updateBanner`, `deleteBanner`, `reorderBanners`), and `src/app/actions/socials.ts` (`createSocial`, `updateSocial`, `deleteSocial`, `reorderSocials`), each guarded by `requireAdmin()`, validated by its Zod schema, and audited. `updateSiteSettings` writes the singleton row and revalidates `/`, `/kontak`, `/tentang`, `/cara-pesan`, `/produk`. The settings form (`src/app/(admin)/admin/pengaturan/page.tsx`) exposes: brand name, tagline, logo upload (through `processUpload`, storing only `logoKey`), **WhatsApp number** with helper text `Format internasional tanpa tanda +, contoh 6281234567890` and inline validation, **WhatsApp message template** as a textarea with a legend listing the available placeholders `{brand} {product} {price} {url} {stock}`, a live preview rendered against a sample product, address line, Google Maps embed URL with a hint on how to obtain it, email, phone display, SEO title, and SEO description with a character counter. The banner page (`/admin/banner`) supports multiple banners with image upload, title, subtitle, CTA label/href, active toggle, and reordering. The socials page (`/admin/sosial`) supports platform, label, URL (validated as `https://`), order, and active toggle.
  - **Must NOT do**: Do not accept a `waNumber` with `+`, spaces, or dashes. Do not allow a template missing `{product}`. Do not store the Maps embed as raw `<iframe>` HTML — store only the URL and build the iframe in the component with a fixed, safe template. Do not allow a social URL with a non-`https` scheme.
  - **Closes**: GAP-3, GAP-4, GAP-8
  - **Parallelization**: After T19 and T17. Parallel with T20.
  - **References (executor has NO interview context)**: developers.google.com/maps/documentation/embed (embed URL form); nextjs.org/docs/app/api-reference/functions/revalidatePath; better-auth docs are irrelevant here.
  - **Acceptance criteria (agent-executable)**: Changing the brand name and saving updates the public header on the next request. Setting `waNumber: "0812"` shows an inline error and writes nothing. Changing the template updates the generated WhatsApp link on a product page. Saving settings writes exactly one audit row. Reordering banners changes the public home order.
  - **QA scenarios**: Happy: `.omo/evidence/t23-settings/save.png` plus a `curl` of `/` showing the new brand name in `.omo/evidence/t23-settings/public.html`. Failure: submit `waNumber` with a `+` and assert rejection plus an unchanged DB row — `.omo/evidence/t23-settings/wa-validation.txt`.
  - **Commit**: `feat(admin): add banner, site settings, and social link management`
  - **Recommended task executor category**: unspecified-high

### W3 — CMS extras

- [x] 24. Implement the page editor and the safe Markdown renderer
  - **What to do**: `npm install marked dompurify isomorphic-dompurify` (or `remark`/`rehype` if preferred — pick ONE and record the choice in `docs/SECURITY.md`). Create `src/lib/markdown.ts` exporting `renderMarkdown(md: string): string` that parses Markdown and then sanitizes the HTML with an explicit allowlist: tags `p, br, strong, em, del, ul, ol, li, h2, h3, h4, blockquote, a, code, pre, hr, table, thead, tbody, tr, th, td`; attributes `a[href, title, rel, target]` only; `href` must match `^(https?://|mailto:|/)`. Force `rel="noopener noreferrer nofollow"` and `target="_blank"` on external links. Strip every `script`, `style`, `iframe`, `object`, `embed`, `form`, `input`, and every `on*` attribute. Create `src/app/actions/pages.ts` with `updatePage` (guarded, validated, audited, revalidating the corresponding public path). Create `src/app/(admin)/admin/halaman/[slug]/page.tsx` with a title field, a Markdown textarea, a live preview tab that calls the same `renderMarkdown` on the server, and a character count. Only the slugs `tentang`, `cara-pesan`, and `kontak` are editable; reject any other slug.
  - **Must NOT do**: Do not use `dangerouslySetInnerHTML` with unsanitized output anywhere. Do not allow raw HTML passthrough in Markdown. Do not allow an iframe or a script in the rendered result even if the admin types it. Do not add a WYSIWYG editor.
  - **Closes**: GAP-4, GAP-8, GAP-10
  - **Parallelization**: After T19 and T18. Parallel with T25.
  - **References (executor has NO interview context)**: github.com/cure53/DOMPurify (allowlist config); github.com/markedjs/marked; OWASP XSS Prevention Cheat Sheet (output encoding, sanitization).
  - **Acceptance criteria (agent-executable)**: Unit tests assert `renderMarkdown('<script>alert(1)</script>')` contains no `<script`, `renderMarkdown('[x](javascript:alert(1))')` drops the href, `renderMarkdown('<img src=x onerror=alert(1)>')` produces no `onerror`, and `renderMarkdown('**bold**')` produces `<strong>bold</strong>`. Saving a page updates the public route on the next request. Editing `slug=hacker` returns an error.
  - **QA scenarios**: Happy: `.omo/evidence/t24-pages/editor.png` plus the rendered public page in `.omo/evidence/t24-pages/public.html`. Failure: paste an XSS payload into the editor, save, and `curl` the public page asserting zero occurrences of `<script` and `onerror` — `.omo/evidence/t24-pages/xss.txt`.
  - **Commit**: `feat(cms): add page editor with sanitized markdown rendering`
  - **Recommended task executor category**: deep-high

- [x] 25. Implement order-step CRUD with reordering
  - **What to do**: Create `src/app/actions/order-steps.ts` with `createStep`, `updateStep`, `deleteStep`, `reorderSteps`, all guarded, validated, and audited. Reordering accepts an ordered array of ids and rewrites `sortOrder` inside a single `db.transaction`. Create `src/app/(admin)/admin/langkah-pesan/page.tsx` with an ordered list, up/down buttons (or drag-and-drop), inline add, edit, an active toggle, and delete with confirmation. Revalidate `/cara-pesan` after every mutation.
  - **Must NOT do**: Do not allow more than 12 steps. Do not allow an empty title. Do not renumber by rewriting every row on each keystroke — only on explicit save or reorder.
  - **Closes**: GAP-4
  - **Parallelization**: After T19. Parallel with T24.
  - **References (executor has NO interview context)**: orm.drizzle.team/docs/transactions; nextjs.org/docs/app/api-reference/functions/revalidatePath.
  - **Acceptance criteria (agent-executable)**: Playwright: add three steps, reorder so the third is first, and confirm `/cara-pesan` renders them in the new order. Deactivating a step removes it from the public page but keeps it in admin.
  - **QA scenarios**: Happy: `.omo/evidence/t25-steps/reorder.png`. Failure: submit an empty title and assert rejection with no new row — `.omo/evidence/t25-steps/empty.txt`.
  - **Commit**: `feat(cms): add order step management with reordering`
  - **Recommended task executor category**: unspecified-low

- [x] 26. Build the media library and the admin dashboard
  - **What to do**: Create `src/app/(admin)/admin/media/page.tsx` listing every file under `MEDIA_ROOT` (walk the sharded directories, read dimensions with `sharp.metadata()` lazily and cache per request), showing a thumbnail grid with the storage key, dimensions, and size. Actions: copy key to clipboard, and delete — deletion must be blocked with `Gambar ini dipakai oleh produk X.` when any `productImages.storageKey` or `banners.imageKey` or `siteSettings.logoKey` references it. Add an orphan filter that lists files referenced by nothing. Create `src/app/(admin)/admin/page.tsx` (dashboard) showing: total active products, total sold-out products, total categories, total media files, the 5 most recently updated products, the 5 lowest-stock active products, and the 10 most recent audit entries. All counts come from SQL aggregate queries, not in-memory filtering.
  - **Must NOT do**: Do not delete a referenced file. Do not load every image at full size into the grid (use the `-sm` variant for thumbnails). Do not compute counts by fetching all rows.
  - **Closes**: GAP-7, GAP-13
  - **Parallelization**: After T17 and T21.
  - **References (executor has NO interview context)**: orm.drizzle.team/docs/select (`count`, `orderBy`, `limit`); sharp.pixelplumbing.com/api-input (metadata).
  - **Acceptance criteria (agent-executable)**: The library shows every uploaded file. Attempting to delete an in-use image is blocked with the product name. Deleting an orphan removes the file and the row count drops. The dashboard counts match direct SQL `SELECT COUNT(*)` results for the same filters.
  - **QA scenarios**: Happy: `.omo/evidence/t26-media/library.png` and `.omo/evidence/t26-media/dashboard.png`. Failure: delete an in-use image and assert the file still exists on disk — `.omo/evidence/t26-media/in-use-block.txt`.
  - **Commit**: `feat(admin): add media library and dashboard with live counts`
  - **Recommended task executor category**: visual-engineering

### W4 — Public site

- [x] 27. Build the public layout: header, navigation, footer, and 404
  - **What to do**: Create `src/app/(public)/layout.tsx` as a Server Component reading `siteSettings` and `socialLinks` once per request. Header: brand name (or logo when `logoKey` is set), desktop nav, mobile hamburger drawer, and a persistent `Pesan via WA` button on the right using the site-level WhatsApp link. Nav items in Indonesian: Beranda `/`, Produk `/produk`, Tentang `/tentang`, Cara Pesan `/cara-pesan`, Kontak `/kontak`. Footer: brand, tagline, address, email, phone, social icons rendered as `<a rel="noopener noreferrer">` with `aria-label`, and `© <year> <brandName>`. Include a `Langsung ke konten` skip link as the first focusable element. Create `src/app/not-found.tsx` with a friendly Indonesian 404 and a link home. Every component must tolerate a null `siteSettings` row (render a safe fallback brand name, never crash).
  - **Must NOT do**: Do not fetch settings inside each child component (fetch once in the layout and pass down). Do not hardcode any brand string, phone number, or address. Do not use client-side data fetching for the nav.
  - **Closes**: GAP-1, GAP-4, GAP-9
  - **Parallelization**: After T23 (settings exist). Blocks T28–T34.
  - **References (executor has NO interview context)**: nextjs.org/docs/app/api-reference/file-conventions/layout; nextjs.org/docs/app/api-reference/file-conventions/not-found; WAI-ARIA APG (skip link, disclosure navigation).
  - **Acceptance criteria (agent-executable)**: `/` renders a header with 5 nav links, the footer, and the skip link as the first `Tab` target. With `siteSettings` deleted from the DB, `/` still renders 200 with a fallback brand. A random path returns the custom 404 with status 404. At 375 px the nav collapses and the drawer opens.
  - **QA scenarios**: Happy: `.omo/evidence/t27-layout/desktop.png`, `.omo/evidence/t27-layout/mobile-drawer.png`, and `.omo/evidence/t27-layout/404.txt` (status code). Failure: `DELETE FROM siteSettings` then `curl -s -o /dev/null -w "%{http_code}" /` asserting 200 — `.omo/evidence/t27-layout/empty-settings.txt`, then re-seed.
  - **Commit**: `feat(public): add public layout with responsive navigation and footer`
  - **Recommended task executor category**: visual-engineering

- [x] 28. Build the home page: banner carousel, featured products, product grid
  - **What to do**: Create `src/app/(public)/page.tsx` with three sections, each independently guarded: (1) **Banner** — active banners ordered by `sortOrder`; if more than one, a CSS-only scroll-snap carousel with no JavaScript; if zero, the section renders nothing (no empty box). Each banner shows image (or a gradient fallback when `imageKey` is null), title, subtitle, and an optional CTA button. (2) **Produk Unggulan** — active, non-deleted products with `isFeatured`, limited to 8, ordered by `sortOrder` then `updatedAt` desc; the section is hidden entirely when empty. (3) **Semua Produk** — the first 12 active products with a `Lihat semua produk` link to `/produk`; hidden when the catalog is empty, in which case a single friendly empty state renders: `Belum ada produk yang ditampilkan.` Use `export const revalidate = 60` plus explicit `revalidatePath("/")` calls from every admin mutation so updates appear immediately. Set the page metadata from `siteSettings.seoTitle`/`seoDescription` with sane fallbacks.
  - **Must NOT do**: Do not ship a JavaScript carousel library. Do not render a section header for an empty section. Do not fetch all products to compute the featured list in memory. Do not use `dangerouslySetInnerHTML` for banner text.
  - **Closes**: GAP-1, GAP-6, GAP-9
  - **Parallelization**: After T27 and **T29** (the card component must exist first — do not start this task before T29 has landed `src/components/product-card.tsx`). Parallel with T30–T33.
  - **References (executor has NO interview context)**: nextjs.org/docs/app/api-reference/functions/revalidatePath; nextjs.org/docs/app/api-reference/file-conventions/route-segment-config (`revalidate`); developer.mozilla.org/docs/Web/CSS/CSS_scroll_snap (scroll-snap carousel).
  - **Acceptance criteria (agent-executable)**: With the seed data, `/` shows the featured section (2 products), the all-products section (6 products), and no banner section (seed has no banners). Adding an active banner via admin makes the banner section appear. Setting every product `isActive = 0` leaves `/` at 200 with the single empty-state sentence and no section headings.
  - **QA scenarios**: Happy: `.omo/evidence/t28-home/populated.png`. Failure: deactivate all products and banners, capture `.omo/evidence/t28-home/empty.png`, asserting the empty-state text and absence of `undefined` in the HTML.
  - **Commit**: `feat(public): add home page with banner, featured products, and catalog`
  - **Recommended task executor category**: visual-engineering

- [x] 29. Build the product card and the WhatsApp order button
  - **What to do**: Create `src/lib/whatsapp.ts` exporting `buildWhatsAppLink({ waNumber, template, brand, product, price, url, stock }): string` and `renderTemplate(template, vars): string`. It replaces `{brand} {product} {price} {url} {stock}` and strips any unknown `{placeholder}` literally, then `encodeURIComponent`s the message and returns `https://wa.me/<waNumber>?text=<encoded>`. Create `src/components/product-card.tsx` (Server Component) showing the primary image through a hand-written `<img>` with `srcSet={`${mediaUrl(large)} 1600w, ${mediaUrl(small)} 640w`}`, `sizes="(max-width: 640px) 50vw, 25vw"`, explicit `width`/`height` from the DB row to reserve space, `loading="lazy"`, `decoding="async"`, and a neutral placeholder block when there is no image. Show name, `formatRupiah(price)`, and a stock badge: `Tersedia` when `stock > 0`, `Stok habis` when `stock === 0` with the card visually muted. Create `src/components/wa-order-button.tsx` (Server Component) rendering an `<a href={buildWhatsAppLink(...)} target="_blank" rel="noopener noreferrer">` with the label `Pesan via WA`; when `stock === 0` render a `<span aria-disabled="true">` with `Stok habis` instead of a link. Add a `data-testid="wa-order-link"` for E2E.
  - **Must NOT do**: Do not build the link in a Client Component or after hydration. Do not omit `width`/`height` (it causes layout shift, breaking IS-1). Do not emit an `<a>` for a sold-out product. Do not use `next/image`. Do not hardcode `wa.me` with a number from an env var — it must come from the DB settings row.
  - **Closes**: GAP-2, GAP-3
  - **Parallelization**: After T16 (media URL) and T23 (settings). Blocks T28, T30, T31.
  - **References (executor has NO interview context)**: faq.whatsapp.com (click-to-chat `https://wa.me/<number>?text=<urlencoded>`); developer.mozilla.org/docs/Web/HTML/Element/img (srcset/sizes); web.dev/articles/optimize-cls (intrinsic dimensions).
  - **Acceptance criteria (agent-executable)**: Unit tests assert `buildWhatsAppLink` percent-encodes spaces and newlines, includes the product name, replaces every placeholder, and leaves no literal `{` in the output. `renderTemplate` with an unknown `{foo}` drops it. A rendered card for an in-stock product contains one `href` starting `https://wa.me/628000000000?text=`; for a `stock: 0` product it contains no `wa.me` href and shows `Stok habis`.
  - **QA scenarios**: Happy: `.omo/evidence/t29-wa/in-stock.html` showing the generated href, and a decoded message printed alongside. Failure: `.omo/evidence/t29-wa/sold-out.html` asserting zero `wa.me` occurrences and the presence of `Stok habis`.
  - **Commit**: `feat(public): add product card and server-built whatsapp order button`
  - **Recommended task executor category**: deep-low

- [x] 30. Build the product list page with category filter and pagination
  - **What to do**: Create `src/app/(public)/produk/page.tsx` accepting `searchParams: { kategori?: string; q?: string; page?: string }`. Query active, non-deleted products joined to their primary image, filtered by category slug when provided and by a `LIKE` name match when `q` is provided (max 100 chars, escaped), ordered by `sortOrder` then `updatedAt` desc, paginated at 24 per page with real `limit`/`offset` and a total count. Render a category chip row (Semua + each category with a product count), a search input that submits via GET (no client JS required), the card grid, and previous/next pagination preserving the current filters. When the result set is empty, render `Tidak ada produk yang cocok.` with a reset link. Set `generateMetadata` from the active filters so each filter state has a distinct title.
  - **Must NOT do**: Do not paginate in memory. Do not allow `page` above the last page to 500 (clamp it). Do not reflect `q` into the page unescaped. Do not fetch images for products that are not on the current page (avoid an N+1 by joining).
  - **Closes**: GAP-1, GAP-6, GAP-9
  - **Parallelization**: After T29. Parallel with T28, T31.
  - **References (executor has NO interview context)**: nextjs.org/docs/app/api-reference/file-conventions/page (`searchParams` is a Promise in Next 15+); orm.drizzle.team/docs/select (`limit`, `offset`, `leftJoin`, `count`).
  - **Acceptance criteria (agent-executable)**: `/produk` lists 24 cards max per page. `?kategori=<slug>` filters correctly. `?q=xyz` with no match shows the empty state. `?page=999` clamps to the last page instead of erroring. Each filter combination returns 200.
  - **QA scenarios**: Happy: `.omo/evidence/t30-list/filtered.png`. Failure: `curl -s -o /dev/null -w "%{http_code}" "$APP_URL/produk?page=999"` returns 200 — `.omo/evidence/t30-list/out-of-range.txt`.
  - **Commit**: `feat(public): add product list with category filter and pagination`
  - **Recommended task executor category**: unspecified-high

- [x] 31. Build the product detail page with gallery, WA CTA, and structured data
  - **What to do**: Create `src/app/(public)/produk/[slug]/page.tsx`. Load the product by slug where `isActive` and `deletedAt IS NULL`, plus all its images ordered by `sortOrder`, plus up to 4 related products from the same category. `notFound()` when the slug is unknown, inactive, or deleted. Layout: a photo gallery (main image plus thumbnails; CSS-only switching is acceptable, or a small Client Component with keyboard support and `aria-live`), name, `formatRupiah(price)`, stock badge, the `wa-order-button`, the Markdown description rendered through `renderMarkdown`, and a related-products strip. `generateMetadata` returns title `${product.name} - ${brandName}`, the description from the first 160 chars of the plain-text description, and `openGraph.images` pointing at the large variant. Inject JSON-LD `<script type="application/ld+json">` with `@type: "Product"`, `name`, `image`, `description`, `offers: { "@type": "Offer", priceCurrency: "IDR", price, availability: stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" }`. Serialize with `JSON.stringify(...).replace(/</g, "\\u003c")` to prevent tag breakout.
  - **Must NOT do**: Do not render a deleted or inactive product by direct URL. Do not interpolate raw description into the JSON-LD without escaping `<`. Do not show a WA link when the product is sold out. Do not omit the canonical URL.
  - **Closes**: GAP-2, GAP-3, GAP-6
  - **Parallelization**: After T29 and T24 (Markdown renderer). Parallel with T28, T30.
  - **References (executor has NO interview context)**: developers.google.com/search/docs/appearance/structured-data/product; nextjs.org/docs/app/api-reference/functions/generate-metadata; schema.org/Offer.
  - **Acceptance criteria (agent-executable)**: A valid slug returns 200 with the product name, price, gallery, and a `wa.me` href containing the product name. An unknown slug returns 404. A soft-deleted product's URL returns 404. The JSON-LD parses with `JSON.parse` in a test and its `offers.priceCurrency` is `IDR`. A description containing `</script>` does not break the page.
  - **QA scenarios**: Happy: `.omo/evidence/t31-detail/product.png` plus the extracted JSON-LD in `.omo/evidence/t31-detail/jsonld.json`. Failure: soft-delete a product then request its URL asserting 404 — `.omo/evidence/t31-detail/deleted-404.txt`.
  - **Commit**: `feat(public): add product detail page with gallery, wa cta, and json-ld`
  - **Recommended task executor category**: visual-engineering

- [x] 32. Build the About and How-to-Order pages
  - **What to do**: Create `src/app/(public)/tentang/page.tsx` rendering the `pages` row with `slug = "tentang"` through `renderMarkdown` inside a prose container, with the brand name in the heading. Create `src/app/(public)/cara-pesan/page.tsx` rendering the `pages` row with `slug = "cara-pesan"` plus a numbered list of active `orderSteps` ordered by `sortOrder`, each with a large step number, title, and description; when there are zero active steps, hide the list and keep only the Markdown body. Both pages: `generateMetadata` from the page title and a 160-char description; a hidden-on-empty fallback so a missing row still renders 200 with the brand name and a short default paragraph.
  - **Must NOT do**: Do not hardcode the step list. Do not render an empty ordered list. Do not let a missing `pages` row 500 the route.
  - **Closes**: GAP-1, GAP-4, GAP-9
  - **Parallelization**: After T27, T24, T25.
  - **References (executor has NO interview context)**: nextjs.org/docs/app/api-reference/functions/generate-metadata; nextjs.org/docs/app/api-reference/functions/not-found.
  - **Acceptance criteria (agent-executable)**: `/tentang` shows the admin-authored body. `/cara-pesan` shows the steps in `sortOrder` order and matches the count in the DB. With all steps deactivated, `/cara-pesan` shows only the body and no `<ol>`. Deleting the `tentang` row leaves `/tentang` at 200.
  - **QA scenarios**: Happy: `.omo/evidence/t32-pages/about.png` and `how-to-order.png`. Failure: `DELETE FROM pages WHERE slug='tentang'` then `curl` asserting 200 — `.omo/evidence/t32-pages/missing-row.txt`, then re-seed.
  - **Commit**: `feat(public): add about and how-to-order pages driven by cms content`
  - **Recommended task executor category**: visual-engineering

- [x] 33. Build the Contact page with map, socials, and a deep-link form
  - **What to do**: Create `src/app/(public)/kontak/page.tsx`. Sections: (1) contact info from `siteSettings` (address, email as `mailto:`, phone as `tel:` with the display value shown and the raw value in the href); (2) a responsive Google Maps `<iframe>` built from `siteSettings.mapsEmbedUrl` with `loading="lazy"`, `referrerPolicy="no-referrer-when-downgrade"`, a `title` attribute, and `allowFullScreen` — the whole section hidden when the URL is null; (3) social links from the `socialLinks` table as icon buttons with `aria-label` and `rel="noopener noreferrer"`; (4) a **deep-link form** (Client Component) with name, message, and a submit button labelled `Kirim via WhatsApp` that builds `https://wa.me/<waNumber>?text=<encoded composed message>` from the field values plus the brand name, plus a secondary `Kirim via Email` that builds a `mailto:` with a subject and body. No data leaves the browser. Show a small note: `Pesan akan dibuka di aplikasi WhatsApp/email Anda.`
  - **Must NOT do**: Do not POST anywhere. Do not add a Server Action or API route for the contact form. Do not store submitted values. Do not inject `mapsEmbedUrl` into raw HTML — validate it starts with `https://www.google.com/maps/embed` before rendering, otherwise hide the section.
  - **Closes**: GAP-1, GAP-4, GAP-9
  - **Parallelization**: After T27, T29, T23.
  - **References (executor has NO interview context)**: developers.google.com/maps/documentation/embed; faq.whatsapp.com (click-to-chat); developer.mozilla.org/docs/Web/HTML/Element/iframe (sandbox/referrerpolicy).
  - **Acceptance criteria (agent-executable)**: `/kontak` shows the address, a `mailto:` link, a `tel:` link, the socials, and the map iframe when a valid embed URL is set. Typing a name and message then clicking the WA button produces an `href` containing both values percent-encoded. With `mapsEmbedUrl` set to `javascript:alert(1)`, no iframe renders. No network request is made on submit other than the browser navigation (assert via Playwright request interception).
  - **QA scenarios**: Happy: `.omo/evidence/t33-contact/form.png` plus the generated href in `.omo/evidence/t33-contact/href.txt`. Failure: set a malicious `mapsEmbedUrl` and assert the iframe is absent — `.omo/evidence/t33-contact/bad-map.txt`.
  - **Commit**: `feat(public): add contact page with map, socials, and deep-link form`
  - **Recommended task executor category**: visual-engineering

- [x] 34. Add SEO plumbing and run the graceful-empty audit
  - **What to do**: Create `src/app/sitemap.ts` emitting `/`, `/produk`, `/tentang`, `/cara-pesan`, `/kontak`, every active product URL, and every category filter URL, with `lastModified` from `updatedAt`. Create `src/app/robots.ts` allowing `/` and disallowing `/admin`, `/api`, and `/media` (media is fine to allow, but keep `/admin` and `/api` disallowed; include the sitemap URL). Add `metadataBase: new URL(env.APP_URL)` and default `openGraph`/`twitter` metadata in the root layout. Add `src/app/opengraph-image.tsx` using `ImageResponse` at 1200×630 with the brand name and tagline on a solid background (no external font fetch). Then perform the **graceful-empty audit**: write a Playwright spec `e2e/graceful-empty.spec.ts` that, against a database with every optional row deleted (`siteSettings`, `banners`, `pages`, `orderSteps`, `socialLinks`, `categories`, `products`), asserts every public route returns 200, contains no `undefined`, no `NaN`, no `Invalid Date`, no unhandled React error overlay, and still renders the header and footer.
  - **Must NOT do**: Do not include `/admin` URLs in the sitemap. Do not fetch a remote font in `opengraph-image`. Do not let the audit pass by skipping a route.
  - **Closes**: GAP-9, GAP-1
  - **Parallelization**: After T28–T33. Blocks T47's E2E suite.
  - **References (executor has NO interview context)**: nextjs.org/docs/app/api-reference/file-conventions/metadata/sitemap; nextjs.org/docs/app/api-reference/file-conventions/metadata/robots; nextjs.org/docs/app/api-reference/functions/image-response.
  - **Acceptance criteria (agent-executable)**: `curl $APP_URL/sitemap.xml` returns 200 XML listing all six static routes plus one `<url>` per active product. `curl $APP_URL/robots.txt` contains `Disallow: /admin`. The graceful-empty spec passes with all 7 tables emptied. `curl -sI $APP_URL/opengraph-image` returns 200 with `content-type: image/png`.
  - **QA scenarios**: Happy: `.omo/evidence/t34-seo/sitemap.xml` and `robots.txt`. Failure: the emptied-database spec output in `.omo/evidence/t34-seo/empty-db.txt`, then a re-seed to restore state.
  - **Commit**: `feat(public): add sitemap, robots, opengraph image, and empty-state audit`
  - **Recommended task executor category**: unspecified-high

### W5 — Hardening

- [x] 35. Harden `next.config.ts` for standalone output and sharp tracing
  - **What to do**: Rewrite `next.config.ts` with: `output: "standalone"`, `poweredByHeader: false`, `reactStrictMode: true`, `images: { unoptimized: true }`, `experimental: { serverActions: { bodySizeLimit: "6mb" } }` (6 MB because a 5 MB image plus multipart overhead exceeds the 1 MB default), `outputFileTracingIncludes: { "/**": ["./node_modules/@img/**", "./node_modules/sharp/**"] }`, and `typedRoutes: true`. Do **not** enable `cacheComponents`. Do **not** set `serverExternalPackages: ["sharp"]` — sharp must be traced into the standalone bundle, and marking it external moves it back out of the trace, undoing the fix. Add `serverExternalPackages` only for packages that genuinely cannot be bundled, which is none of the current dependencies.
  - **Must NOT do**: Do not leave `poweredByHeader` at its default. Do not omit the `outputFileTracingIncludes` block (sharp's libvips is loaded via `dlopen` and is otherwise absent from the standalone bundle, causing `ERR_DLOPEN_FAILED` at runtime). Do not set `bodySizeLimit` above 8 MB. Do not add `output: "export"` (the app is server-rendered). Do not mark `sharp` external.
  - **Closes**: GAP-10, GAP-11
  - **Parallelization**: After T17 (sharp in use). Blocks T40.
  - **References (executor has NO interview context)**: nextjs.org/docs/app/api-reference/config/next-config-js/output (standalone, tracing includes); github.com/vercel/next.js/issues/97973 (sharp/libvips missing from standalone); nextjs.org/docs/app/api-reference/config/next-config-js/serverActions (`bodySizeLimit`); nextjs.org/docs/app/api-reference/config/next-config-js/poweredByHeader.
  - **Acceptance criteria (agent-executable)**: `npm run build` exits 0 and creates `.next/standalone/server.js`. `grep -q "poweredByHeader: false" next.config.ts`. `curl -sI $APP_URL | grep -ci "x-powered-by"` returns 0. In the standalone output, `ls .next/standalone/node_modules/@img` lists at least one directory.
  - **QA scenarios**: Happy: `npm run build` log in `.omo/evidence/t35-nextconfig/build.log` plus the `@img` listing in `.omo/evidence/t35-nextconfig/tracing.txt`. Failure: temporarily remove `outputFileTracingIncludes`, rebuild, and assert `.next/standalone/node_modules/@img` is empty — `.omo/evidence/t35-nextconfig/tracing-missing.txt`, then restore.
  - **Commit**: `chore(config): enable standalone output with sharp tracing and harden next config`
  - **Recommended task executor category**: unspecified-low

- [x] 36. Implement the hybrid CSP and the full security-header set in `proxy.ts`
  - **What to do**: Extend `src/proxy.ts` with a `buildCsp({ nonce }: { nonce?: string })` helper and a header-writing wrapper. Two profiles:
    - **Admin profile** (matcher `/admin/:path*`): generate `const nonce = Buffer.from(crypto.randomUUID()).toString("base64")`; CSP = `default-src 'self'; script-src 'self' 'nonce-${nonce}' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; frame-src 'self' https://www.google.com; upgrade-insecure-requests`. Set the nonce on the request headers (`x-nonce`) and set the CSP on **both** the request and the response so Next can propagate it to its own scripts.
    - **Public profile** (matcher for everything except `api`, `_next/static`, `_next/image`, `media`, `favicon.ico`, and prefetch requests): CSP = `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; frame-src https://www.google.com; upgrade-insecure-requests`. No nonce here, deliberately, so public pages stay static.
    Always overwrite (never append to) any inbound CSP header. Add on every response: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`, `Cross-Origin-Opener-Policy: same-origin`, and `Strict-Transport-Security: max-age=86400; includeSubDomains` (the staged value; T48 documents the bump to 63072000).
  - **Must NOT do**: Do not apply the nonce profile to public pages (it forces dynamic rendering and destroys IS-1's LCP target). Do not include `'unsafe-eval'` in production. Do not use `'unsafe-inline'` in `script-src` on the admin profile. Do not leave an inbound CSP untouched. Do not put HSTS on plain-HTTP responses in development.
  - **Closes**: GAP-10
  - **Parallelization**: After T10 and T35. Blocks T47.
  - **References (executor has NO interview context)**: nextjs.org/docs/app/guides/content-security-policy (nonce generation, request+response headers, matcher exclusions); OWASP Nextjs_Security_Cheat_Sheet; OWASP Secure Headers Project; developer.mozilla.org/docs/Web/HTTP/Headers/Content-Security-Policy; GHSA-ffhc-5mcf-pf4q (Next rejects malformed nonces — always overwrite).
  - **Acceptance criteria (agent-executable)**: `curl -sI $APP_URL/` shows `content-security-policy` **without** `nonce-` and with `object-src 'none'` and `frame-ancestors 'none'`; it also shows `x-content-type-options: nosniff`, `referrer-policy`, `permissions-policy`, and `strict-transport-security: max-age=86400`. `curl -sI $APP_URL/admin/login` shows a CSP **containing** `nonce-`. A page load with DevTools console shows zero CSP violations on `/` and `/produk`. Sending a request with a bogus inbound `Content-Security-Policy` header still returns the server's own value.
  - **QA scenarios**: Happy: both header dumps in `.omo/evidence/t36-headers/public.txt` and `admin.txt`. Failure: Playwright collects console messages on `/` and `/admin/login` and asserts no `Content Security Policy` violation text — `.omo/evidence/t36-headers/console.txt`.
  - **Commit**: `feat(security): add hybrid csp and strict security headers`
  - **Recommended task executor category**: deep-high

- [x] 37. Run the authorization and validation sweep across every Server Action
  - **What to do**: Enumerate every file in `src/app/actions/` and every Server Action exported anywhere (`grep -rn "use server" src`). For each one, verify and fix so that: (1) the first statement is `await requireAdmin()` (except `signOut`, which uses `getSession()` and tolerates null); (2) every input is parsed by a Zod schema — no `formData.get("x") as string` casts; (3) no function accepts `userId`, `role`, `actorId`, or `isAdmin` as a parameter; (4) every mutation calls `recordAudit`; (5) every mutation calls the correct `revalidatePath` set. Produce `docs/AUTHZ-MATRIX.md` as a table with one row per action: file, action name, guard present (Y/N), schema, audit (Y/N), revalidated paths. Then write `e2e/authz.spec.ts` that calls each mutating endpoint **without** a session (via `page.request.post` against the action's form target where feasible, or by driving the UI in a logged-out context) and asserts no data changes.
  - **Must NOT do**: Do not treat the `proxy.ts` redirect as sufficient. Do not skip an action because it "looks read-only". Do not silence a type error with `as any`. Do not leave a row of the matrix blank.
  - **Closes**: GAP-8
  - **Parallelization**: After all W2/W3 actions exist. Blocks T39 and T47.
  - **References (executor has NO interview context)**: nextjs.org/docs/app/api-reference/directives/use-server (authentication must be checked inside the action); nextjs.org/docs/app/guides/data-security (Data Access Layer, authorization at every entry point); OWASP Top 10 2021 A01 Broken Access Control.
  - **Acceptance criteria (agent-executable)**: `docs/AUTHZ-MATRIX.md` has one row per exported action and every guard/audit column reads `Y`. `grep -rn "as any" src/app/actions` returns nothing. The authz spec passes: a logged-out POST to each mutation leaves the corresponding table's row count unchanged. Deleting `await requireAdmin()` from one action makes the spec fail (verify by temporarily removing it, then restoring).
  - **QA scenarios**: Happy: the matrix file plus the passing spec log in `.omo/evidence/t37-authz/matrix.md` and `spec.log`. Failure: temporarily strip the guard from `updateSiteSettings`, run the spec, and capture the failure in `.omo/evidence/t37-authz/guard-removed-fail.log`, then restore and confirm green.
  - **Commit**: `chore(security): audit and enforce authz plus validation on every server action`
  - **Recommended task executor category**: deep-high

- [x] 38. Build the upload and authentication security test suite
  - **What to do**: Create `src/lib/upload.test.ts`, `src/lib/media.test.ts`, and `src/lib/session.test.ts` covering, at minimum:
    - Upload: PNG/JPEG/WebP accepted; `.txt`→`.png` rename rejected; SVG with `<script>` rejected; polyglot (JPEG header + PHP payload) accepted but the stored bytes contain no `<?php`; 6 MB rejected before buffering; 7000 px rejected; EXIF-rotated JPEG produces correctly oriented output; a failed second variant leaves no orphan file.
    - Media: traversal keys (`..`, encoded `%2e%2e`, absolute paths, backslashes, NUL) all rejected; a valid key resolves under `MEDIA_ROOT`; delete is idempotent.
    - Session: `requireAdmin` redirects for no session / wrong role / 2FA not enrolled; a session for a banned user is rejected.
    Add `e2e/auth-security.spec.ts`: 6 wrong passwords → 429; 6 wrong TOTP codes → 429; the 429 survives a container restart; `/admin` with a forged cookie redirects rather than 500; the sign-up endpoint returns 4xx.
  - **Must NOT do**: Do not use `file.type` in any test to simulate an upload — construct real byte buffers. Do not mock `sharp` (the point is to exercise the real encoder). Do not mark a test `skip` to make the suite green.
  - **Parallelization**: After T17, T16, T11. Parallel with T37.
  - **Closes**: GAP-7, GAP-5
  - **References (executor has NO interview context)**: github.com/sindresorhus/file-type (test fixtures); OWASP File Upload Cheat Sheet; better-auth.com/docs/concepts/rate-limit (429 behavior).
  - **Acceptance criteria (agent-executable)**: `npm run test -- --run` and `npx playwright test e2e/auth-security.spec.ts` both exit 0. The suite contains at least 20 upload assertions. Coverage for `src/lib/upload.ts` is at least 90% (`npx vitest run --coverage`).
  - **QA scenarios**: Happy: `.omo/evidence/t38-secsuite/unit.log` and `e2e.log`. Failure: temporarily allow `image/svg+xml` in the allowlist, run the suite, capture the failing SVG test in `.omo/evidence/t38-secsuite/svg-fail.log`, then revert.
  - **Commit**: `test(security): cover upload hardening, media traversal, and auth throttling`
  - **Recommended task executor category**: deep-high

- [x] 39. Run the dependency and secret audit and write the security documentation
  - **What to do**: Run `npm audit --omit=dev` and resolve every high/critical finding (upgrade or, if unavoidable, document a compensating control). Run `npx tsc --noEmit` and `npm run lint` clean. Secret scan: build the app, then grep `.next/static/**/*.js` for every value in `.env` and assert zero hits; also grep the repo for `BETTER_AUTH_SECRET=`, `password`, and long base64 strings outside `.env.example`. Verify `.gitignore` covers `.env*` and `media/`. Confirm no `NEXT_PUBLIC_*` variable carries a secret. Write `docs/SECURITY.md` with: the threat model table (asset → threat → control → where implemented → how verified), the header policy, the upload policy, the auth policy (rate limits, session lifetime, 2FA), the authorization model, the secret-management rules, the dependency-update cadence, and a pre-launch checklist of every item in this plan's security scope.
  - **Must NOT do**: Do not suppress an audit finding with `--force` without recording why. Do not commit a real secret to make a test pass. Do not document a control that is not implemented — every row must point at a file and a passing test.
  - **Closes**: GAP-10
  - **Parallelization**: After T36, T37, T38.
  - **References (executor has NO interview context)**: docs.npmjs.com/cli/commands/audit; OWASP ASVS v4 (verification requirements); nextjs.org/docs/app/guides/production-checklist.
  - **Acceptance criteria (agent-executable)**: `npm audit --omit=dev --audit-level=high` exits 0. The bundle grep for every `.env` value returns 0 matches. `docs/SECURITY.md` contains at least 15 threat rows, each naming a file path. `git check-ignore -v .env` succeeds.
  - **QA scenarios**: Happy: `npm audit` output and the grep result in `.omo/evidence/t39-audit/npm-audit.txt` and `secret-scan.txt`. Failure: temporarily add `NEXT_PUBLIC_LEAK=BETTER_AUTH_SECRET_VALUE` to `.env`, rebuild, and assert the grep **finds** it — `.omo/evidence/t39-audit/leak-detected.txt`, then remove it and confirm zero again.
  - **Commit**: `docs(security): add threat model and complete dependency plus secret audit`
  - **Recommended task executor category**: deep-low

### W6 — Operations

- [x] 40. Write the multi-stage Dockerfile with a non-root runner and a sharp smoke test
  - **What to do**: Create `Dockerfile` with four stages. `base`: `node:22-alpine`, `RUN apk add --no-cache libc6-compat vips-dev` (build) / `vips` (runtime). `deps`: copy `package.json` and `package-lock.json`, `RUN npm ci`. `builder`: copy `deps` node_modules plus the source, set `NEXT_TELEMETRY_DISABLED=1`, `RUN npm run build` — the build must **not** receive any secret env var, only `NEXT_PUBLIC_*` if any. `runner`: `node:22-alpine`, `ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0`, `RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001`, copy `public/`, `.next/standalone/`, `.next/static/` (to `.next/static`), `RUN mkdir -p /data/media && chown -R nextjs:nodejs /data`, `USER nextjs`, `EXPOSE 3000`, `HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"`, `CMD ["node", "server.js"]`. Create `src/app/api/health/route.ts` returning `{ ok: true }` with a cheap `SELECT 1` against MySQL and 503 when the DB is unreachable. Add `.dockerignore` covering `.env*`, `node_modules`, `.next`, `.git`, `.omo`, `media`, `test-results`, `playwright-report`, `docs`.
  - **Must NOT do**: Do not copy `.env` into the image (Next copies it into `.next/standalone` and it would ship as a secret). Do not run as root. Do not use `node:latest`. Do not omit `.next/static` or `public` (the standalone server does not include them and the site renders unstyled). Do not run `npm ci` in the runner stage.
  - **Closes**: GAP-11, GAP-13
  - **Parallelization**: After T35. Blocks T41.
  - **References (executor has NO interview context)**: github.com/vercel/next.js/tree/canary/examples/with-docker (multi-stage layout, standalone copy paths); nextjs.org/docs/app/api-reference/config/next-config-js/output (standalone does not include `public` or `.next/static`); github.com/vercel/next.js/issues/97973 (sharp tracing); docs.docker.com/develop/develop-images/multistage-build.
  - **Acceptance criteria (agent-executable)**: `docker build -t reevee:test .` exits 0. `docker run --rm reevee:test id -u` prints `1001` (non-root). `docker run --rm reevee:test ls node_modules/@img` lists at least one entry. `docker history reevee:test` shows no layer containing a secret (grep the image filesystem for the `BETTER_AUTH_SECRET` value: `docker run --rm reevee:test sh -c "grep -r \"$SECRET\" /app || echo clean"` prints `clean`).
  - **QA scenarios**: Happy: build log in `.omo/evidence/t40-docker/build.log` plus the `id -u` and `@img` outputs. Failure: temporarily remove the `vips` runtime package, run the container, and capture the sharp load error — `.omo/evidence/t40-docker/sharp-missing.txt`, then restore.
  - **Commit**: `build(docker): add multi-stage image with non-root runner and healthcheck`
  - **Recommended task executor category**: deep-high

- [x] 41. Write the production compose file and the Caddy reverse proxy config
  - **What to do**: Set an explicit top-level `name: reevee` in `docker-compose.prod.yml` so the project name — and therefore every volume name — is deterministic and does not depend on the checkout directory. Create `docker-compose.prod.yml` with three services and no more:
    - `mysql`: `image: mysql:8.4`, `command: --character-set-server=utf8mb4 --collation-server=utf8mb4_0900_ai_ci`, env from `MYSQL_ROOT_PASSWORD`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` (read from the server-side `.env`), volume `mysql_data:/var/lib/mysql`, `healthcheck: test: ["CMD-SHELL", "mysqladmin ping -h 127.0.0.1 -u root -p\"$$MYSQL_ROOT_PASSWORD\" --silent"]`, `networks: [internal]`, **no `ports:` mapping**.
    - `app`: `build: { context: ., dockerfile: Dockerfile }`, `image: reevee:${IMAGE_TAG:-latest}`, `env_file: .env`, `environment: NODE_ENV=production`, `volumes: media_data:/data/media`, `depends_on: mysql: { condition: service_healthy }`, `networks: [internal, web]`, **no `ports:` mapping**.
    - `caddy`: `image: caddy:2-alpine`, `ports: ["80:80", "443:443", "443:443/udp"]`, volumes `./Caddyfile:/etc/caddy/Caddyfile:ro`, `caddy_data:/data`, `caddy_config:/config`, `networks: [web]`, `depends_on: [app]`.
    Networks: `internal` (`internal: true`) and `web`. Named volumes: `mysql_data`, `media_data`, `caddy_data`, `caddy_config`. Create `Caddyfile`: `<domain> { encode zstd gzip; reverse_proxy app:3000 { header_up X-Forwarded-Proto {scheme}; header_up X-Real-IP {remote_host} }; header { -Server } }` with `<domain>` read from the env via `{$DOMAIN}`. Create `.env.prod.example` documenting every key (`DOMAIN`, `DATABASE_URL` pointing at `mysql:3306`, `MYSQL_*`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `APP_URL`, `MEDIA_ROOT=/data/media`, `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, `SEED_ADMIN_*`).
  - **Must NOT do**: Do not publish a MySQL port. Do not publish the app port (Caddy is the only entry point). Do not put `media_data` inside the image or on a bind mount that a rebuild could clear. Do not use `latest` in production without an explicit `IMAGE_TAG`. Do not add Redis, a load balancer, or a fourth service. Do not pass `--default-authentication-plugin` to MySQL 8.4 — that option was removed in 8.4 and the container will refuse to start; `caching_sha2_password` is already the default.
  - **Closes**: GAP-11, GAP-13, GAP-15
  - **Parallelization**: After T40. Blocks T42–T48.
  - **References (executor has NO interview context)**: hub.docker.com/_/mysql (8.4 LTS; `--default-authentication-plugin` is not a valid 8.4 flag); dev.mysql.com/doc/refman/8.4/en/upgrading-from-previous-series.html (removed server options); caddyserver.com/docs/quick-starts/reverse-proxy; docs.docker.com/compose/compose-file (top-level `name`, depends_on conditions, networks, volumes).
  - **Acceptance criteria (agent-executable)**: `docker compose -f docker-compose.prod.yml config` validates with no error and prints a project name of `reevee`. `docker compose -f docker-compose.prod.yml up -d` brings all three healthy. `docker compose ps` shows `mysql` with no published port. `docker volume ls | grep reevee` shows `reevee_media_data`, `reevee_mysql_data`, `reevee_caddy_data`, `reevee_caddy_config`. `curl -sI https://<domain>` returns 200 with a valid certificate. `ss -tlnp | grep 3306` on the host is empty.
  - **QA scenarios**: Happy: `docker compose ps` output and the HTTPS `curl -I` in `.omo/evidence/t41-compose/up.txt` and `https.txt`, plus `docker volume ls` in `volumes.txt`. Failure: `docker compose stop mysql` then `curl` the site and assert a 503 from the health-aware app rather than a hang — `.omo/evidence/t41-compose/db-down.txt`, then start it again.
  - **Commit**: `build(deploy): add production compose with mysql and caddy`
  - **Recommended task executor category**: deep-high

- [x] 42. Write the migrate, deploy, and rollback scripts
  - **What to do**: Create `scripts/migrate.sh`: `set -euo pipefail`; `cd "$(dirname "$0")/.."`; `docker compose -f docker-compose.prod.yml run --rm --no-deps -e NODE_ENV=production app node scripts/migrate.mjs`. **This wrapper is required** because T5 created only `scripts/migrate.mjs` (a Node entry point run by `npm run db:migrate` on the host) — inside the container the app image runs it directly with `node`, so the shell wrapper is the container-facing entry point. Create `scripts/deploy.sh`: `set -euo pipefail`; `cd` to the repo root; require a clean git tree (`[ -z "$(git status --porcelain)" ]`); `TAG=$(git rev-parse --short HEAD)`; `export IMAGE_TAG=$TAG`; `docker compose -f docker-compose.prod.yml build`; **run `bash scripts/migrate.sh` before starting the new app**; `docker compose -f docker-compose.prod.yml up -d --remove-orphans`; poll `docker compose -f docker-compose.prod.yml exec -T app node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"` up to 60 s; on failure, print the last 100 log lines and exit non-zero without rolling back automatically (rollback is a deliberate act). Create `scripts/rollback.sh`: requires the target tag as `$1`, verifies the image exists locally (`docker image inspect "reevee:$1"`), sets `IMAGE_TAG=$1`, runs `docker compose -f docker-compose.prod.yml up -d`, and polls health. Write `scripts/README.md` documenting the exact commands.
  - **Must NOT do**: Do not run `db:migrate` inside the app's start command (it would race across replicas and hide failures). Do not auto-rollback on a failed deploy. Do not use `docker compose down -v` anywhere (it destroys the volumes). Do not deploy without a git tag. Do not reference `scripts/migrate.mjs` from a compose file directly — the container needs the shell wrapper's `cd` and env handling.
  - **Closes**: GAP-11, GAP-14
  - **Parallelization**: After T41. Blocks T48.
  - **References (executor has NO interview context)**: docs.docker.com/compose/reference/run (`--rm --no-deps`); orm.drizzle.team/docs/migrations (forward-only migrations); 12factor.net (build/release/run separation).
  - **Acceptance criteria (agent-executable)**: `bash -n scripts/migrate.sh scripts/deploy.sh scripts/rollback.sh` exits 0 for every script. `scripts/migrate.sh` exists and is referenced by `deploy.sh` (assert with grep). A full `scripts/deploy.sh` on the VPS exits 0 and the site serves 200. `scripts/rollback.sh <previous-tag>` brings the previous version back and health passes. Running `deploy.sh` with uncommitted changes exits non-zero with a clear message.
  - **QA scenarios**: Happy: the deploy transcript in `.omo/evidence/t42-deploy/deploy.log` and the rollback transcript in `rollback.log`, both ending in a healthy poll. Failure: deploy with a deliberately broken build and assert a non-zero exit plus the log tail, and that the previously running version is still serving — `.omo/evidence/t42-deploy/failed-deploy.txt`.
  - **Commit**: `build(deploy): add migrate, deploy, and rollback scripts`
  - **Recommended task executor category**: deep-low

- [ ] 43. Harden the host: firewall, SSH, and Docker daemon exposure
  - **What to do**: Create `scripts/harden-host.sh`, idempotent and safe to re-run, that: (1) checks it is running as root and refuses otherwise; (2) installs `ufw` if absent; (3) sets `ufw default deny incoming`, `ufw default allow outgoing`, `ufw allow 22/tcp`, `ufw allow 80/tcp`, `ufw allow 443/tcp`, `ufw --force enable`, and prints the resulting status; (4) writes `/etc/ssh/sshd_config.d/99-hardening.conf` with `PasswordAuthentication no`, `PermitRootLogin prohibit-password`, `KbdInteractiveAuthentication no`, `MaxAuthTries 3`, `ClientAliveInterval 300` — **only after** verifying `/root/.ssh/authorized_keys` exists and is non-empty, and refusing to write it otherwise so the operator cannot lock themselves out; (5) runs `sshd -t` and reloads only on success; (6) installs `unattended-upgrades` for security patches; (7) sets Docker's `iptables` behavior expectation in a comment (compose already publishes only 80/443); (8) prints a verification checklist. Create `docs/HOST-HARDENING.md` documenting the manual prerequisites (create a non-root sudo user, copy the SSH key, test the key login in a second session) and a rollback path.
  - **Must NOT do**: Do not disable SSH password auth before confirming an authorized key exists. Do not change the SSH port in the same run as disabling passwords. Do not install a control panel. Do not open 3306 or 3000. Do not enable HSTS preload anywhere.
  - **Closes**: GAP-15
  - **Parallelization**: After T41. Parallel with T44.
  - **References (executor has NO interview context)**: ubuntu.com/server/docs/security-firewall (ufw); man.openbsd.org/sshd_config (`PasswordAuthentication`, `PermitRootLogin`); ubuntu.com/server/docs/security-automatic-updates.
  - **Acceptance criteria (agent-executable)**: After running, `ufw status verbose` shows `Status: active`, `Default: deny (incoming)`, and exactly three ALLOW rules (22, 80, 443). `sshd -T | grep -i passwordauthentication` prints `passwordauthentication no`. `ss -tlnp` shows nothing listening on 3306 or 3000 publicly. Re-running the script makes no further changes (idempotent).
  - **QA scenarios**: Happy: `ufw status verbose` and `sshd -T` output in `.omo/evidence/t43-host/firewall.txt` and `ssh.txt`. Failure: run the script on a host with an empty `authorized_keys` and assert it refuses with a clear message and leaves password auth enabled — `.omo/evidence/t43-host/lockout-guard.txt`.
  - **Commit**: `build(host): add idempotent firewall and ssh hardening script`
  - **Recommended task executor category**: deep-low

- [ ] 44. Write the backup script with GFS rotation and atomic writes
  - **What to do**: Create `scripts/backup.sh` with `set -euo pipefail` and an `flock -n /var/lock/reevee-backup.lock` guard so overlapping runs exit early. Steps: read config from `/etc/reevee/backup.env`; `STAMP=$(date -u +%Y%m%dT%H%M%SZ)`; `DEST=/var/backups/reevee/$STAMP`; `mkdir -p "$DEST"`; dump the DB with `docker compose -f /opt/reevee/docker-compose.prod.yml exec -T mysql mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" --single-transaction --quick --routines --events --no-tablespaces --default-character-set=utf8mb4 "$MYSQL_DATABASE" > "$DEST/db.sql.tmp"` then `mv "$DEST/db.sql.tmp" "$DEST/db.sql"`; archive media with `docker run --rm -v reevee_media_data:/data:ro -v "$DEST":/backup alpine tar czf /backup/media.tar.gz -C /data .` — this volume name is guaranteed by the top-level `name: reevee` set in T41, so do not hardcode a directory-derived name; write `"$DEST/manifest.txt"` with the git SHA, the MySQL version, row counts for `products`, `productImages`, `user`, and the media file count; `gzip -9 "$DEST/db.sql"`; then rotate: keep the last 7 daily, 4 weekly (Sunday), and 12 monthly (1st) directories and delete the rest; optionally run `rclone copy "$DEST" "$RCLONE_REMOTE"` when configured; echo a summary. Verify the dump is non-empty (`[ -s "$DEST/db.sql.gz" ]`) before declaring success.
  - **Must NOT do**: Do not write backups inside the web root or any directory Caddy serves. Do not dump without `--single-transaction`. Do not leave a `.tmp` file behind on failure (use `trap`). Do not store the DB password on the command line in a way that leaks into `ps` for a long time — prefer `MYSQL_PWD` or a defaults file with mode 600. Do not delete the newest backup during rotation.
  - **Closes**: GAP-14
  - **Parallelization**: After T41. Parallel with T43.
  - **References (executor has NO interview context)**: dev.mysql.com/doc/refman/8.4/en/mysqldump.html (`--single-transaction`, `--routines`, `--events`, `--no-tablespaces`); serversinc.io (atomic dump + rotation + restore test pattern); docs.docker.com (named volume mount into a throwaway container).
  - **Acceptance criteria (agent-executable)**: `bash scripts/backup.sh` exits 0 and creates a directory containing `db.sql.gz`, `media.tar.gz`, and `manifest.txt`. `gunzip -t` on the dump succeeds. The manifest's row counts match `SELECT COUNT(*)` run live. Running it twice in parallel results in exactly one completed backup. After 9 daily runs, exactly 7 daily directories remain.
  - **QA scenarios**: Happy: the backup directory listing plus `gunzip -t` output in `.omo/evidence/t44-backup/run.txt`. Failure: `docker compose stop mysql` then run the script and assert a non-zero exit, no `.tmp` residue, and no half-written backup directory marked complete — `.omo/evidence/t44-backup/fail-clean.txt`.
  - **Commit**: `build(ops): add atomic mysql and media backup with gfs rotation`
  - **Recommended task executor category**: deep-high

- [ ] 45. Write the restore script and the automated restore test
  - **What to do**: Create `scripts/restore.sh <backup-dir>` that requires an explicit `--yes` flag, refuses to run against a non-empty target without it, then: creates a throwaway database `reevee_restore_verify`, loads `db.sql.gz` into it, untars media into a temp dir, and prints row counts. Create `scripts/restore-test.sh` — the **weekly automated proof** — that: picks the newest backup, spins up a disposable `mysql:8.4` container on a temporary network with a random root password, waits for `mysqladmin ping`, creates a scratch database, pipes `db.sql.gz` into it, asserts the row counts for `products`, `productImages`, `user`, `siteSettings`, and `pages` match the values recorded in `manifest.txt`, untars `media.tar.gz` into a temp dir and asserts the file count matches the manifest, then removes the container and temp dir via `trap`. Exit 0 only when every assertion holds; print a clear `RESTORE TEST PASSED` / `FAILED` line. Also implement `scripts/restore-prod.sh` for the real recovery path: stop `app`, drop and recreate the database, load the dump, restore the media volume via a throwaway container, run migrations (they are already in the dump, so this must be a no-op), start `app`, poll health.
  - **Must NOT do**: Do not run the restore test against the production database. Do not skip the row-count comparison (a dump that loads but is empty must fail). Do not leave the throwaway container running after a failure. Do not make `restore-prod.sh` reachable without `--yes`.
  - **Closes**: GAP-14
  - **Parallelization**: After T44. Blocks T46 and T48.
  - **References (executor has NO interview context)**: dev.mysql.com/doc/refman/8.4/en/mysqldump.html; serversinc.io (restore-test-into-throwaway-container pattern); docs.docker.com/engine/reference/commandline/run (`--rm`, `--network`).
  - **Acceptance criteria (agent-executable)**: `bash scripts/restore-test.sh` exits 0 and prints `RESTORE TEST PASSED`, with row counts matching the manifest exactly. Corrupting the dump (truncate it) makes the script exit non-zero and print `RESTORE TEST FAILED`. `docker ps -a` shows no leftover container after either path. `restore-prod.sh` without `--yes` exits non-zero without touching anything.
  - **QA scenarios**: Happy: `.omo/evidence/t45-restore/pass.log`. Failure: truncate the newest `db.sql.gz`, run the test, capture the failure and the absence of leftover containers — `.omo/evidence/t45-restore/fail.log`.
  - **Commit**: `build(ops): add restore script and automated weekly restore verification`
  - **Recommended task executor category**: deep-high

- [ ] 46. Install the cron schedule and the optional offsite copy hook
  - **What to do**: Create `scripts/install-cron.sh` that writes `/etc/cron.d/reevee` with: `15 2 * * * root /opt/reevee/scripts/backup.sh >> /var/log/reevee-backup.log 2>&1` and `30 3 * * 0 root /opt/reevee/scripts/restore-test.sh >> /var/log/reevee-restore-test.log 2>&1`, sets mode 644, and validates with `cron` syntax expectations. Add `/etc/logrotate.d/reevee` rotating both logs weekly with 8 rotations. Document the optional offsite step in `docs/RUNBOOK.md`: install `rclone`, `rclone config` with an S3/R2 remote, set `RCLONE_REMOTE` in `/etc/reevee/backup.env`, and note that the backup script copies the completed directory when the variable is set. Add a `scripts/check-backup-freshness.sh` that exits non-zero when the newest backup is older than 26 hours, intended to be wired into an external uptime monitor.
  - **Must NOT do**: Do not put the cron in a user crontab that requires a login shell environment. Do not run the restore test on the same schedule minute as the backup. Do not require offsite to be configured for the plan to be complete (it is documented and optional).
  - **Closes**: GAP-14
  - **Parallelization**: After T45.
  - **References (executor has NO interview context)**: man7.org/linux/man-pages/man5/crontab.5; rclone.org/docs (S3/R2 remote); man7.org/linux/man-pages/man8/logrotate.8.
  - **Acceptance criteria (agent-executable)**: After `install-cron.sh`, `cat /etc/cron.d/reevee` shows both lines with the exact schedule. `run-parts --test /etc/cron.d` or `grep -c "" /etc/cron.d/reevee` returns 2. `check-backup-freshness.sh` exits 0 right after a backup and non-zero when the newest backup is artificially aged with `touch -d '2 days ago'`.
  - **QA scenarios**: Happy: the cron file and a freshness check in `.omo/evidence/t46-cron/cron.txt` and `freshness.txt`. Failure: age the newest backup and assert a non-zero exit — `.omo/evidence/t46-cron/stale.txt`.
  - **Commit**: `build(ops): schedule nightly backup and weekly restore verification`
  - **Recommended task executor category**: unspecified-low

- [ ] 47. Build the Playwright end-to-end suite for the three business-critical flows
  - **What to do**: `npm install -D @playwright/test && npx playwright install --with-deps chromium`. Create `playwright.config.ts` with `baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000"`, `retries: 0` locally / `1` in CI, `use: { trace: "retain-on-failure", screenshot: "only-on-failure", video: "retain-on-failure" }`, and a `webServer` block only when `E2E_BASE_URL` is unset. Write three specs:
    1. `e2e/public-order.spec.ts` — open `/`, click the first product card, assert the detail page shows the name and price, assert the WA link `href` starts with `https://wa.me/` and its decoded `text` contains the product name, assert `target="_blank"` and `rel` includes `noopener`. Then assert a sold-out product's page has no `wa.me` link.
    2. `e2e/admin-crud.spec.ts` — log in with the seeded admin, then complete the TOTP challenge by reading the base32 secret from `[data-testid="totp-secret"]` during enrollment (T13 renders it there on the setup page only) and generating the code with `otplib`'s `authenticator.generate(secret)`. The spec must handle both cases: a fresh admin who still needs enrollment (walk the setup flow, capture the secret, finish enrollment) and an already-enrolled admin (use the secret captured into a gitignored `.auth/totp-secret.txt` on the first run, or reset 2FA via `/admin/akun` before the run). Then create a product with an image, assert it appears at `/produk`, edit the price, assert the public page shows the new price on reload, soft-delete it, assert it is gone from `/produk`, restore it from `/admin/sampah`, assert it returns.
    3. `e2e/security-headers.spec.ts` — collect console messages on `/` and `/admin/login` and assert zero CSP violations; assert `/admin` without a session redirects to `/admin/login`; assert an uploaded SVG is rejected with a visible error message.
    Add `e2e/helpers/auth.ts` with `loginAsAdmin(page)` and `generateTotp(secret)` (thin wrapper over `otplib`'s `authenticator.generate`). Add `.auth/` to `.gitignore` — the captured TOTP secret must never be committed.
  - **Must NOT do**: Do not use `page.waitForTimeout` as a synchronization primitive — use web-first assertions. Do not hardcode the production password in the spec; read `E2E_ADMIN_EMAIL`/`E2E_ADMIN_PASSWORD` from env. Do not skip a spec to get a green run. Do not commit `.auth/`.
  - **Closes**: GAP-1, GAP-3, GAP-6, GAP-7
  - **Parallelization**: After T36 and T37. Blocks T48.
  - **References (executor has NO interview context)**: playwright.dev/docs/test-configuration; playwright.dev/docs/api/class-page (web-first assertions); github.com/yeojz/otplib (TOTP generation for tests).
  - **Acceptance criteria (agent-executable)**: `npx playwright test` exits 0 with 3 spec files and at least 12 tests. Each spec produces a trace on failure. The admin spec completes create → public-visible → edit → public-updated → delete → restore without a manual step. Running the suite twice in a row passes both times (idempotent against a seeded DB).
  - **QA scenarios**: Happy: `.omo/evidence/t47-e2e/pass.log` plus `playwright-report/index.html` archived. Failure: break the WA template to omit `{product}`, run the suite, capture the failing assertion in `.omo/evidence/t47-e2e/fail.log`, then restore.
  - **Commit**: `test(e2e): cover public ordering, admin crud, and security headers`
  - **Recommended task executor category**: deep-high

- [ ] 48. Write the runbook and the Indonesian admin guide, then run the production smoke test
  - **What to do**: Create `docs/RUNBOOK.md` covering, each as a numbered procedure with copy-pasteable commands: first-time VPS provisioning (create a sudo user, copy the SSH key, verify key login in a second session, run `harden-host.sh`, install Docker + compose plugin, clone the repo to `/opt/reevee`, create `.env` from `.env.prod.example` with `chmod 600`, generate `BETTER_AUTH_SECRET` and `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` with `openssl rand -base64 48`, point DNS A/AAAA at the VPS, run `deploy.sh`, complete the first 2FA enrollment); the swap guard (check `free -m`, create a 2 GB swapfile when RAM < 4 GB, set `vm.swappiness=10`); routine deploy; rollback; restoring from backup including the exact `restore-prod.sh` invocation and the expected downtime; rotating every secret; adding a second admin; bumping HSTS from 86400 to 63072000 after two weeks of stable HTTPS; updating dependencies (the `npm audit` cadence); reading the audit log; and an incident checklist (compromised admin → revoke sessions + reset 2FA + rotate `BETTER_AUTH_SECRET` + review `auditLog`). Create `docs/ADMIN-GUIDE.md` in Indonesian with screenshots-ready placeholders: how to log in, enroll the authenticator, change the WhatsApp number and message template, add a product with photos, mark a product sold out, edit About/How to Order/Contact, reorder banners and steps, restore a deleted product, and what to do if the authenticator is lost. Then run the **production smoke test**: from a clean checkout, `docker compose build && docker compose up -d`, then a scripted checklist that asserts the site loads over HTTPS, `/admin` redirects, login + 2FA works, a product create/delete round-trip succeeds, `/media/<key>` serves with immutable cache, `curl -I` shows every required header, `scripts/restore-test.sh` exits 0, and `docker compose ps` shows three healthy services. Record the whole run.
  - **Must NOT do**: Do not document a command you have not executed in this task. Do not include a real secret or a real admin password in either document. Do not mark the smoke test complete with any failed assertion. Do not bump HSTS to the long value inside this task (that is a documented post-launch step).
  - **Closes**: GAP-14, GAP-11, GAP-15
  - **Parallelization**: Last implementation task; after T42, T45, T46, T47.
  - **References (executor has NO interview context)**: all prior tasks' evidence; ubuntu.com/server/docs/security-firewall; docs.docker.com/compose; caddyserver.com/docs/automatic-https; better-auth.com/docs/plugins/2fa (lost-authenticator recovery).
  - **Acceptance criteria (agent-executable)**: Both documents exist and every fenced command block is either executed in the smoke test or explicitly marked as a post-launch step. The smoke-test transcript shows 12/12 checks passing. `docs/ADMIN-GUIDE.md` is written in Indonesian and contains no English UI labels that do not match the actual interface. A grep of both docs for the `.env` secret value returns 0 matches.
  - **QA scenarios**: Happy: the full smoke-test transcript in `.omo/evidence/t48-smoke/smoke.log` plus `docker compose ps` output. Failure: run the smoke test with `mysql` stopped and assert the checklist fails at the first DB-dependent step with a clear message rather than a false pass — `.omo/evidence/t48-smoke/fail-fast.log`.
  - **Commit**: `docs(ops): add runbook, admin guide, and production smoke test`
  - **Recommended task executor category**: writing

- [x] 49. Add cart state library and WhatsApp cart message
  - **What to do**: Create `src/lib/cart.ts` (pure, no React): `CART_STORAGE_KEY`, `CartItem { slug, name, price, stock, qty }`, `clampQty(qty, stock)` returning 0 when the qty is non-finite/`stock <= 0`/below 1 and otherwise `Math.min(floor(qty), stock)`, `addItem(items, item, qty)` merging by slug and clamping the merged quantity to `item.stock`, `setQty(items, slug, qty)` removing the line when the clamp yields 0, `removeItem`, `cartCount`, `cartSubtotal`, `serializeCart`, and `parseCart(raw)` which returns `[]` for corrupt input and re-validates every field. Extend `src/lib/whatsapp.ts` with `buildCartMessage({ brand, items, subtotal })` and `buildCartWhatsAppLink({ waNumber, ... })` because the admin's single-product template cannot express a multi-line order.
  - **Must NOT do**: Do not decrement stock or persist an order server-side. Do not trust the localStorage payload — always re-clamp on read. Do not break the existing `renderTemplate`/`buildWhatsAppLink` contract.
  - **Closes**: none (scope amendment, see `## Scope OUT`)
  - **Parallelization**: Blocks T50 and T51.
  - **References (executor has NO interview context)**: react.dev/reference/react/useSyncExternalStore; developer.mozilla.org/docs/Web/API/Window/localStorage.
  - **Acceptance criteria (agent-executable)**: `npx vitest run src/lib/cart.test.ts` exits 0 with every clamp, merge, removal, and corrupt-payload case covered. A decoded cart WhatsApp link contains one numbered block per line with quantity and a subtotal.
  - **QA scenarios**: Happy: `.omo/evidence/cart/report.md` unit-test section. Failure: a tampered payload with `qty: 999` is re-clamped to the product's stock instead of being trusted.
  - **Commit**: `feat(cart): add cart state library and whatsapp cart message`
  - **Recommended task executor category**: deep-low

- [x] 50. Add cart provider, header badge, and add-to-cart controls
  - **What to do**: Create `src/components/cart-provider.tsx` (Client Component) backed by `useSyncExternalStore` over localStorage, exposing `items`, `count`, `subtotal`, `add`, `updateQty`, `remove`, `clear`. Mount it in `src/app/(public)/layout.tsx` so every public route shares one cart. Add `src/components/cart-link.tsx` (header badge, `data-testid="cart-count"`) and render it in `src/components/public/public-header.tsx` without turning the header into a Client Component. Add `src/components/add-to-cart-button.tsx` and use it on the product card and the product detail page next to the existing WhatsApp button.
  - **Must NOT do**: Do not read `env` or import `@/lib/media` from a Client Component. Do not call `setState` synchronously inside an effect (React 19 lint error) — use `useSyncExternalStore`. Do not render an add button for a sold-out product.
  - **Closes**: none (scope amendment)
  - **Parallelization**: After T49. Blocks T51.
  - **References (executor has NO interview context)**: react.dev/reference/react/useSyncExternalStore.
  - **Acceptance criteria (agent-executable)**: Adding the same product twice merges into one line. The badge count survives a reload. A sold-out product renders `add-to-cart-disabled` and no `add-to-cart` button. The header still renders as server markup.
  - **QA scenarios**: Happy: `.omo/evidence/cart/produk-desktop.png`. Failure: `/produk/topi-baseball-polos` shows zero add buttons and an inert span — `.omo/evidence/cart/report.md`.
  - **Commit**: `feat(cart): add cart provider, header badge, and add-to-cart controls`
  - **Recommended task executor category**: deep-low

- [x] 51. Add the cart page with quantity editing and WhatsApp handoff
  - **What to do**: Create `src/app/(public)/keranjang/page.tsx` as a thin Server Component that loads `getSiteSettings()` and `env.APP_URL`, then renders `src/components/cart-view.tsx` (Client Component). The view lists each line with a quantity stepper (clamped to stock, disabled at both bounds), a per-line total, a remove action, a subtotal, a clear action, an empty state linking back to `/produk`, and a `Pesan via WhatsApp` button built with `buildCartWhatsAppLink`. Set `robots: { index: false }`.
  - **Must NOT do**: Do not build the WhatsApp link on the server (the cart only exists in the browser). Do not allow a quantity above stock or below 1. Do not render an empty list.
  - **Closes**: none (scope amendment)
  - **Parallelization**: After T50.
  - **References (executor has NO interview context)**: nextjs.org/docs/app/api-reference/file-conventions/page.
  - **Acceptance criteria (agent-executable)**: `/keranjang` returns 200. Steppers clamp at 1 and at the product's stock. Removing every line shows the empty state. The WhatsApp href decodes to a numbered list with quantities and a subtotal.
  - **QA scenarios**: Happy: `.omo/evidence/cart/keranjang-desktop.png` and `keranjang-mobile.png`. Failure: clearing the cart shows the empty state and stores `[]` — `.omo/evidence/cart/report.md`.
  - **Commit**: `feat(cart): add cart page with quantity editing and whatsapp handoff`
  - **Recommended task executor category**: visual-engineering

## Final verification wave

- [ ] F1. Plan compliance audit
  - Verify every task T1–T48 is marked `[x]` with its evidence directory present under `.omo/evidence/` and non-empty. Verify every `Closes: GAP-n` reference resolves to a gap row in `## Scope`, and that all 16 gap rows have at least one closing task. Verify no task in `## Todos` violates `## Scope OUT` (grep the diff for `checkout`, `payment`, `shipping`, `dangerouslySetInnerHTML` outside the sanitizer, `next/image`, `redis`, `s3` (`cart` is permitted per the 2026-11-23 scope amendment)). Verify every task carries all eight required nested lines and a valid executor category. Produce `.omo/evidence/F1-compliance/report.md` with a per-task table: task, evidence present, acceptance re-run result, gaps closed, category valid.
  - **Recommended task executor category**: unspecified-high

- [ ] F2. Code quality review
  - Run `npm run typecheck`, `npm run lint`, `npm run test -- --run`, and `npm audit --omit=dev --audit-level=high`; all must exit 0. Review the diff for: `any` casts, `@ts-ignore`, commented-out code, `console.log` in server code paths, duplicated validation rules between `src/lib/validation` and Server Actions, missing `await` on DB calls, N+1 queries in the public pages, and any `process.env` read outside `src/env.ts`. Confirm every Server Action's first statement is a guard. Produce `.omo/evidence/F2-quality/report.md` listing every finding with file:line and severity, and confirm zero open high-severity findings.
  - **Recommended task executor category**: deep-high

- [ ] F3. Real manual QA
  - From a clean checkout on the VPS: `docker compose build && docker compose up -d`. Then execute the twelve-check production checklist by hand with the browser: (1) site loads over HTTPS with a valid cert; (2) `/admin` redirects to login; (3) login + TOTP reaches the dashboard; (4) create a product with two photos and see it at `/produk`; (5) edit its price and see the change on reload; (6) mark it sold out and confirm the WA button becomes inert; (7) delete and restore it from trash; (8) change the WhatsApp number and confirm the generated link uses the new one; (9) edit the About page and confirm the public page changes; (10) `/media/<key>` returns `immutable` cache headers; (11) `curl -I` shows CSP, HSTS, nosniff, frame-ancestors; (12) `scripts/restore-test.sh` exits 0. Capture a screenshot per step into `.omo/evidence/F3-manual/` and write `report.md` with a PASS/FAIL line per check plus the observed value.
  - **Recommended task executor category**: deep-high

- [ ] F4. Ideal-state fidelity
  - Walk IS-1 through IS-16 one row at a time. For each, name the artifact that proves it (a file, a test, a header dump, a screenshot, or a command output), open that artifact, and record the observed value against the row's threshold. Specifically measure IS-1 with Lighthouse mobile on `/` (Performance ≥ 90, LCP < 2.5 s, CLS < 0.1) against the production build, and IS-11 by timing a full `restore-prod.sh` on a scratch VPS (must be under 30 minutes). Write `.omo/evidence/F4-fidelity/report.md` with 16 rows: IS id, claim, evidence path, observed value, verdict. Any row without a passing observation blocks handoff and must be returned to the owning task.
  - **Recommended task executor category**: deep-high

## Commit strategy

One commit per task, in task order, using the Conventional Commit line given in each task's `Commit` field. No commit may mix two tasks. Every commit must leave `npm run typecheck && npm run lint` green; if a task cannot be green alone, it was split wrong and must be split.

Branching: `main` is always deployable. Each wave may optionally use a `wave/w0-foundation` style branch merged with `--no-ff` once the wave gate passes; if the executor works solo, committing straight to `main` is acceptable provided every commit is green.

Tags: `v0.1.0` after W4 (site works end to end), `v1.0.0` after F4 passes. Every production deploy tags the image with the short git SHA (T42), so a rollback target is always addressable.

Never commit: `.env`, `.env.*` except `.env.example` and `.env.prod.example`, `media/`, `.omo/evidence/`, `test-results/`, `playwright-report/`, `node_modules/`, `.next/`.

Commit message bodies: when a change is non-obvious (the `proxy.ts` rename, the sharp tracing block, the DB-backed rate limit, the hybrid CSP), add a one-paragraph body explaining why, so a future reader does not "simplify" the control away.

## Success criteria

Each ideal-state row must be traceable to the task that delivers it, the QA scenario that proves it, and the evidence file that records the proof.

| IS | Delivering task(s) | Proving QA scenario | Evidence path |
| --- | --- | --- | --- |
| IS-1 | T27, T28, T29, T35, T36 | F4 Lighthouse mobile run on `/` (Perf ≥ 90, LCP < 2.5 s, CLS < 0.1) | `.omo/evidence/F4-fidelity/lighthouse-home.json` |
| IS-2 | T21, T29, T30 | T29 sold-out render test asserting no `wa.me` href and a `Stok habis` label | `.omo/evidence/t29-wa/sold-out.html` |
| IS-3 | T23, T29, T31, T47 | T29 decoded-href test plus T47 `public-order.spec.ts` | `.omo/evidence/t29-wa/in-stock.html`, `.omo/evidence/t47-e2e/pass.log` |
| IS-4 | T23, T24, T25, T32, T33 | T24 save-then-public-reflect, T25 reorder, T32 missing-row 200, T33 map/socials render | `.omo/evidence/t24-pages/public.html`, `t25-steps/reorder.png`, `t32-pages/missing-row.txt`, `t33-contact/form.png` |
| IS-5 | T8, T10, T11, T12, T13, T14, T38 | T12 enumeration-equality test, T38 429-then-restart test, T14 rate-limit screenshot | `.omo/evidence/t12-login/enumeration.txt`, `t38-secsuite/e2e.log`, `t14-challenge/ratelimit.png` |
| IS-6 | T20, T21, T22, T28, T30, T31 | T21 create → public visible → edit → public updated; T22 delete → public 404 → restore | `.omo/evidence/t21-products/create-with-gallery.png`, `t31-detail/deleted-404.txt` |
| IS-7 | T16, T17, T38 | T38 unit suite (SVG, polyglot, oversize, wrong type) and T17 polyglot byte check | `.omo/evidence/t38-secsuite/unit.log`, `t17-upload/polyglot.txt` |
| IS-8 | T11, T18, T37 | T37 authz matrix plus logged-out mutation spec asserting unchanged row counts | `.omo/evidence/t37-authz/matrix.md`, `t37-authz/spec.log` |
| IS-9 | T27, T28, T32, T33, T34 | T34 graceful-empty spec over all public routes with 7 tables emptied | `.omo/evidence/t34-seo/empty-db.txt` |
| IS-10 | T2, T35, T36, T39 | T36 header dumps for public and admin, plus T39 bundle secret scan | `.omo/evidence/t36-headers/public.txt`, `admin.txt`, `t39-audit/secret-scan.txt` |
| IS-11 | T44, T45, T46, F4 | T45 `RESTORE TEST PASSED` plus F4 timed `restore-prod.sh` under 30 min | `.omo/evidence/t45-restore/pass.log`, `.omo/evidence/F4-fidelity/report.md` |
| IS-12 | T15, T18 | T15 change-password / revoke-sessions / reset-2FA Playwright flow | `.omo/evidence/t15-account/change-password.png` |
| IS-13 | T40, T41, T42 | T42 deploy + rollback transcripts both ending healthy | `.omo/evidence/t42-deploy/deploy.log`, `rollback.log` |
| IS-14 | T16, T41, T42 | T41/T42 redeploy then `curl` a pre-existing media key still 200 | `.omo/evidence/t41-compose/https.txt`, `t16-media/serve.txt` |
| IS-15 | T41, T43 | T43 `ufw status verbose` (3 rules) and `sshd -T` (password auth off) plus `ss -tlnp` with no 3306 | `.omo/evidence/t43-host/firewall.txt`, `ssh.txt` |
| IS-16 | T21, T22 | T21 rollback test: a failed upload leaves no product row and no orphan file | `.omo/evidence/t21-products/rollback.txt` |

Definition of done for the whole plan: all 48 tasks and F1–F4 are `[x]`, every evidence directory is populated, `docs/SECURITY.md` and `docs/RUNBOOK.md` exist and are accurate, the production stack is running over HTTPS on the real domain with three healthy containers, and the newest backup has a passing restore-test log.

