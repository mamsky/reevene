---
slug: reevee-catalog-cms
status: review-complete
intent: clear
review_required: true
pending-action: handoff delivered with review receipts; awaiting user decision to execute
plan: .omo/plans/reevee-catalog-cms.md
review:
  mode: inline self-review — NOT an independent dual review
  execution: both momus and oracle subagents failed to start (ProviderModelNotFoundError: opencode/gpt-5-nano); a librarian probe also timed out after 30 minutes. Delegation is unavailable in this session, so the review was performed by the planning agent itself.
  caveat: findings are real and were each verified against the plan text, but they carry no independent-context advantage. A true momus + oracle review still needs to run once delegation works.
  rounds: 1
  findings: 12
  blockers_fixed: 3
  major_fixed: 7
  minor_fixed: 2
  verdict: PASS after fixes (self-assessed)
approach: Next.js 16.4 LTS (App Router, TS strict, output standalone) + MySQL 8.4 LTS via Drizzle, dijalankan sebagai 3 container (app + mysql + caddy) dengan Docker Compose di VPS. Situs publik 100% content-driven; CMS admin dengan Better Auth (signup mati, role admin, TOTP 2FA wajib, rate limit berbasis database) + Server Actions ber-Zod; WhatsApp order link dibangun di server dari template admin; hardening (CSP, header ketat, upload magic-byte + sharp re-encode, audit log) sebagai todo kelas satu; media di volume persisten; backup harian + restore test otomatis + runbook.
owner-decisions:
  deploy-target: VPS root penuh (SSH + sudo), domain sendiri
  contact-form: deep link ke WhatsApp/email client, tanpa penyimpanan pesan di server
  admin-2fa: TOTP wajib saat setup, backup codes, trust-device 30 hari
superseded: cPanel/shared hosting (dipilih di m0022, diganti di m0021)
notes:
  - Scaffold script tidak bisa dijalankan (tidak ada shell tool di sesi ini); plan ditulis langsung dengan 9 header template verbatim dan urutan benar.
  - Metis gap analysis dijalankan inline karena subagent gagal (ProviderModelNotFoundError gpt-5-nano).
  - Plan berisi 48 todo implementasi (T1-T48) + F1-F4, masing-masing 8 nested field wajib.
---

# Draft: reevee-catalog-cms

## Affected user and ideal state

**Affected users (3):**

1. **Pembeli / visitor** — datang dari link Instagram/TikTok/WA, mayoritas HP Android mid-range di jaringan seluler. Hari ini: tidak ada situs sama sekali. Setelah: buka link, lihat produk + harga + stok, tekan satu tombol, WhatsApp terbuka dengan pesan yang sudah berisi nama produk.
2. **Admin / pemilik usaha** — non-teknis, pakai HP atau laptop. Hari ini: tidak ada cara mengubah konten tanpa developer. Setelah: login (password + kode 6 digit), ubah banner/teks/kontak/nomor WA, tambah-edit-hapus produk beserta foto/harga/stok, perubahan langsung terlihat di situs.
3. **Developer / operator (kamu)** — deploy, backup, restore, update dependency. Hari ini: repo kosong, VPS + domain sudah ada tapi belum ada aplikasi. Setelah: `git push` → build → `docker compose up -d`, backup harian otomatis + restore test mingguan, rollback satu perintah, nol secret di git.

| Row | Statement | Reason |
| --- | --- | --- |
| IS-1 | Halaman beranda (banner, produk unggulan, daftar produk) tampil < 2,5 s LCP di HP mid-range 4G, tanpa layout shift. | Mayoritas trafik dari referral sosial di mobile; halaman lambat = pesanan hilang. |
| IS-2 | Setiap kartu produk menampilkan foto, nama, harga terformat Rupiah, dan status stok; produk habis ditandai jelas dan tombol pesannya nonaktif. | Mencegah chat WA sia-sia dan pembeli kecewa. |
| IS-3 | Menekan "Pesan via WA" membuka WhatsApp dengan pesan terisi otomatis: nama produk (+ harga + link produk). Pembeli tinggal kirim. | Menghilangkan friksi mengetik = konversi naik. |
| IS-4 | Halaman Tentang, Cara Pesan, dan Kontak menampilkan konten yang ditulis admin (teks, langkah, alamat, peta, sosial), bukan string hardcoded. | Pemilik bisa ganti info bisnis tanpa developer. |
| IS-5 | Admin login dengan email+password lalu kode TOTP; kredensial salah tidak membocorkan apakah email terdaftar; percobaan berulang dibatasi lintas proses dan lintas restart. | Pintu satu-satunya ke CMS harus tahan brute force dan credential stuffing. |
| IS-6 | Admin bisa tambah/edit/hapus produk (foto, harga, stok, deskripsi) dan perubahan langsung tampil di situs publik tanpa rebuild dan tanpa data basi. | Stok diubah harian; data basi = pesanan salah. |
| IS-7 | Upload foto menolak non-gambar, file kebesaran, SVG/HTML yang menyamar sebagai gambar; foto yang diterima di-re-encode dan disajikan dengan header aman. | Upload adalah vektor RCE/XSS nomor satu di aplikasi CMS. |
| IS-8 | Setiap aksi mutasi admin divalidasi di server, diotorisasi di server, dan tercatat di audit log (aktor + waktu + before/after). | Cek di client bisa dilewati; log memungkinkan deteksi penyalahgunaan. |
| IS-9 | Kalau admin mengosongkan sebuah seksi, situs publik menyembunyikan seksi itu atau memakai placeholder — bukan menampilkan "undefined" atau error 500. | Editor non-teknis pasti akan meninggalkan field kosong. |
| IS-10 | Situs mengirim security header ketat (CSP, HSTS, nosniff, frame-ancestors), tidak mengirim X-Powered-By, dan tidak ada secret di bundle client maupun di git. | Memblokir kelas serangan otomatis yang paling umum dan kebocoran kredensial. |
| IS-11 | Operator bisa memulihkan seluruh situs (DB + gambar) dari backup terdokumentasi < 30 menit, dan **backup itu terbukti bisa di-restore** karena ada restore test otomatis. | Host down / salah hapus / ransomware tidak boleh fatal; backup yang tidak pernah diuji bukan backup. |
| IS-12 | Admin yang berhenti bisa dicabut aksesnya seketika (revoke semua session + ganti password + reset 2FA). | Pergantian staf adalah sumber kebocoran kredensial paling umum di UMKM. |
| IS-13 | Deploy versi baru = satu perintah, dan rollback ke versi sebelumnya juga satu perintah, tanpa menyentuh database secara manual. | Deploy yang menakutkan membuat orang berhenti memperbarui dependency — dan itu jadi celah. |
| IS-14 | Foto produk tetap ada setelah deploy ulang, restart container, maupun rebuild image. | Kalau media di dalam image, setiap deploy menghapus katalog. |
| IS-15 | VPS tidak mengekspos port database ke internet; hanya 80/443 terbuka, dan SSH tidak menerima login password. | Database yang terbuka ke internet adalah cara tercepat menuju ransomware. |
| IS-16 | Situs tetap bisa diakses saat admin sedang mengedit, dan edit yang gagal tidak meninggalkan data setengah jadi. | Edit produk multi-tabel (produk + foto) harus atomik. |

| Row | Difference vs today | Reason | Closed by |
| --- | --- | --- | --- |
| GAP-1 | Belum ada aplikasi, belum ada halaman publik. | Tidak ada kanal katalog mandiri. | W0–W4 |
| GAP-2 | Belum ada model produk (foto/harga/stok) maupun status habis. | Tidak ada sumber data produk. | W0.3, W2.11–W2.14 |
| GAP-3 | Belum ada nomor WA, template pesan, atau tombol pesan. | Tidak ada jalur konversi ke WhatsApp. | W2.16, W4.29 |
| GAP-4 | Belum ada penyimpanan konten yang bisa diedit admin. | Semua konten akan hardcoded. | W0.3, W2.16–W3.21 |
| GAP-5 | Belum ada autentikasi, session, 2FA, atau pembatasan percobaan login. | /admin akan terbuka atau tidak ada sama sekali. | W1.6–W1.10 |
| GAP-6 | Belum ada CRUD produk maupun invalidasi tampilan publik. | Admin tidak bisa mengelola katalog. | W2.10–W2.15, W4.24–W4.25 |
| GAP-7 | Belum ada jalur upload, validasi tipe file, atau pipeline re-encode. | Upload mentah = risiko RCE/XSS. | W2.13, W5.35 |
| GAP-8 | Belum ada validasi server, otorisasi per-aksi, atau audit log. | Server Actions tanpa guard = IDOR/privilege escalation. | W1.7, W2.10–W2.16, W5.32, W5.34 |
| GAP-9 | Belum ada strategi fallback untuk konten kosong. | Situs akan menampilkan "undefined" saat field dikosongkan. | W4.22–W4.28 |
| GAP-10 | Belum ada security header, CSP, atau manajemen secret. | Eksposur XSS/clickjacking/kebocoran env. | W5.31, W5.36 |
| GAP-11 | Belum ada Dockerfile, compose, reverse proxy, atau pipeline deploy. | VPS masih kosong; belum ada jalan menjalankan aplikasi. | W6.37–W6.41 |
| GAP-12 | Belum ada UI revoke session / ganti password / reset 2FA. | Akun admin tidak bisa diamankan saat staf keluar. | W1.9 |
| GAP-13 | Belum ada volume persisten untuk media. | Foto akan hilang setiap rebuild image. | W1.11, W6.38 |
| GAP-14 | Belum ada backup, restore test, atau runbook pemulihan. | Tidak ada jalan pulih dari kehilangan data. | W6.42–W6.44 |
| GAP-15 | Belum ada firewall, hardening SSH, atau isolasi network Docker. | VPS baru terekspos default: SSH password, port terbuka. | W6.37 |
| GAP-16 | Belum ada transaksi database untuk operasi multi-tabel. | Edit produk + foto bisa tersimpan separuh saat gagal. | W2.11, W2.14 |

## Components (topology ledger)

| id | Outcome (one line) | Status | Evidence path |
| --- | --- | --- | --- |
| C1 | Fondasi & data layer: Next.js 16.4 + TS strict + Tailwind v4, env tervalidasi, MySQL 8.4 via Drizzle, migrasi + seed idempoten, transaksi. | active | `src/lib/db/`, `drizzle/`, `src/env.ts` |
| C2 | Situs publik content-driven: Beranda, Tentang, Cara Pesan, Kontak, daftar & detail produk, SEO, graceful-empty. | active | `src/app/(public)/` |
| C3 | Alur pesan WhatsApp: template admin-editable, placeholder produk, tombol server-rendered, status habis. | active | `src/lib/whatsapp.ts`, `src/components/wa-order-button.tsx` |
| C4 | Autentikasi admin: Better Auth + admin plugin + 2FA TOTP wajib, signup mati, rate limit database, cookie aman, sesi 8 jam, revoke, ganti password. | active | `src/lib/auth.ts`, `src/app/api/auth/[...all]/route.ts` |
| C5 | CMS admin: shell, CRUD produk + galeri foto, kategori, banner, halaman, langkah pesan, sosial, pengaturan situs, media library, audit log. | active | `src/app/(admin)/admin/`, `src/app/actions/` |
| C6 | Keamanan & operasi: CSP/header, validasi upload, audit, Docker multi-stage, compose (app+mysql+caddy), firewall, backup/restore test, runbook, E2E. | active | `src/proxy.ts`, `next.config.ts`, `Dockerfile`, `docker-compose.prod.yml`, `scripts/`, `e2e/` |

## Findings (cited)

1. **Next.js 16 mengganti `middleware.ts` → `proxy.ts`** (runtime Node.js, `runtime` config dilarang). — nextjs.org/blog/next-16; /docs/app/guides/upgrading/version-16
2. **Versi stabil: 16.4.x LTS**; patch terbaru `v16.4.6` (2026-11-09). Security release Nov 2026 memperbaiki isu high severity di 16.4.5 → **pin `next@>=16.4.6`**. — github.com/vercel/next.js/releases/tag/v16.4.6; nextjs.org/blog/november-2026-security-release
3. **Next.js 16 butuh Node.js ≥ 20.9**; Node 18 tidak didukung, Node 20 EOL April 2026 → **Node 22 LTS** di image. — nextjs.org/docs/app/getting-started/installation
4. **Cache Components aktif default untuk app baru di 16.4** dan jadi default di 17. Kami sengaja **tidak** mengaktifkannya. — nextjs.org/blog/next-16-4
5. **Nonce CSP memaksa dynamic rendering di semua halaman**, mematikan static optimization/ISR, tidak kompatibel dengan PPR. Karena itu nonce hanya di `/admin/*`. — nextjs.org/docs/app/guides/content-security-policy; OWASP Nextjs_Security_Cheat_Sheet
6. **Server Actions**: cek `Origin` vs `Host` bawaan, body limit 1 MB, action ID terenkripsi; multi-proses butuh `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` stabil. **Auth tetap wajib dicek di dalam action**, bukan hanya di proxy. — nextjs.org/docs/app/guides/server-actions; /docs/app/api-reference/directives/use-server; nextjs.org/docs/app/guides/production-checklist
7. **Better Auth**: cookie `httpOnly`, `secure` di production, `sameSite=lax`; rate limit default 100/10 s, endpoint auth 3/10 s. **Default disimpan di memori** → hilang saat restart dan tidak berlaku lintas proses; gunakan `rateLimit.storage: "database"` (tabel `rateLimit`: `key`, `count`, `lastRequest`). `disableSignUp: true` didukung. Admin plugin: role `admin`/`user` + revoke session. — better-auth.com/docs/concepts/rate-limit; /docs/reference/options
8. **Better Auth 2FA**: `twoFactor()` + `twoFactorClient()`; `enable()` mengembalikan `totpURI` + `backupCodes`, `twoFactorEnabled` tetap `false` sampai kode TOTP diverifikasi; sign-in mengembalikan `twoFactorRedirect: true`; `twoFactorPage` untuk redirect; `storeBackupCodes: "encrypted"`; TOTP menerima kode ±1 periode; `trustDevice` 30 hari. **QR dirender lokal** (URI berisi secret). — better-auth.com/docs/plugins/2fa
9. **Next.js standalone + Docker**: multi-stage (deps → builder → runner), `output: "standalone"`, salin `public` + `.next/static` ke posisi yang benar, `HOSTNAME=0.0.0.0`, `PORT=3000`, jalankan sebagai non-root user. `.next` harus writable oleh user tersebut. — github.com/vercel/next.js/tree/canary/examples/with-docker; nextjs.org/docs/app/api-reference/config/next-config-js/output
10. **`.env` di build context ikut tersalin ke `.next/standalone`** dan masuk ke image. Rahasia harus diberikan saat runtime (compose `env_file`/`environment`), bukan dibangun ke image. `NEXT_PUBLIC_*` di-inline saat build → hanya untuk nilai non-rahasia. — nextjs.org/docs/app/api-reference/config/next-config-js/output; examples/with-docker README
11. **`output: 'standalone'` tidak menyalin `libvips` milik `sharp`** karena dimuat via `dlopen`, bukan `require` → runtime crash `ERR_DLOPEN_FAILED` (issue masih terbuka). Mitigasi: `outputFileTracingIncludes` untuk `node_modules/@img/**` + `node_modules/sharp/**`, plus smoke test yang benar-benar memanggil sharp dari output standalone. — github.com/vercel/next.js/issues/97973; issue #59346
12. **MySQL 8.4 LTS** tersedia sebagai image resmi (`mysql:8.4`); healthcheck `mysqladmin ping`; data di named volume; `--single-transaction --routines --events` untuk dump konsisten; `--no-tablespaces` menghindari error privilege. — hub.docker.com/_/mysql; serversinc.io (automated mysql backups in docker)
13. **Backup yang tidak diuji = bukan backup**: dump ke file `.tmp` lalu `mv` (agar dump gagal tidak terlihat sukses), `set -euo pipefail`, `flock` anti-overlap, rotasi GFS (7 harian / 4 mingguan / 12 bulanan), salinan offsite terenkripsi, dan **restore test otomatis** ke container sementara yang memverifikasi jumlah baris. — serversinc.io; sysbrix.com (Ghost + Caddy + MySQL)
14. **Caddy** menangani TLS otomatis (Let's Encrypt) dan reverse proxy; app sebaiknya bind ke `127.0.0.1` saja atau hanya di network internal Docker sehingga Caddy satu-satunya pintu publik. — sysbrix.com; dev.to (Next.js + Docker + Caddy)
15. **Upload tidak boleh masuk image**: tulis ke volume terpisah, disajikan lewat route handler dengan key regex ketat. — vercel.com/kb (upload files); nextjs.org/docs (standalone output)
16. **Validasi tipe file dari magic bytes**, bukan `file.type`; re-encode dengan sharp membuang payload yang menempel. — cadence.withremote.ai/blog/file-uploads-nextjs
17. **Repo saat ini kosong** (0 entri) → greenfield, app menempati root repo.

## Decisions (with rationale)

- **D1 — Stack**: Next.js 16.4.x LTS + TypeScript `strict` + React 19.3 + Tailwind v4 + Drizzle ORM + `mysql2` + MySQL 8.4 LTS + Zod + Better Auth (+ admin & twoFactor plugin) + sharp + `file-type` + `react-qr-code`. Tanpa UI library berat.
- **D2 — Topologi 3 container**: `app` (Next standalone, non-root, tanpa port publik), `mysql` (8.4, hanya di network internal, **tanpa** port ke host), `caddy` (80/443, TLS otomatis, satu-satunya pintu masuk). Media di named volume `media_data`; DB di `mysql_data`. Semua rahasia lewat `.env` di server (mode 600), tidak pernah masuk image.
- **D3 — Versi database dikunci oleh image tag**: `mysql:8.4` → boleh memakai `utf8mb4_0900_ai_ci` dan fitur MySQL 8. Tag image adalah kontraknya; upgrade DB = keputusan sadar dengan migrasi teruji, bukan kejutan hosting.
- **D4 — Semua konten dari DB**: banner, produk, kategori, halaman, langkah pesan, sosial, dan pengaturan situs punya tabel sendiri (bukan satu blob JSON) supaya tervalidasi tipe dan bisa diurutkan.
- **D5 — Otorisasi berlapis**: `proxy.ts` hanya gate kasar (redirect cepat); setiap Server Action dan layout admin memanggil `requireAdmin()` yang membaca session dari cookie. Tidak ada `userId`/`role` yang diterima sebagai parameter dari client.
- **D6 — 2FA wajib**: setelah login password, bila `twoFactorEnabled === false` admin dipaksa ke `/admin/2fa/setup` sebelum route admin lain bisa diakses; verifikasi lewat `/admin/2fa`. Backup codes ditampilkan sekali, disimpan terenkripsi. QR dirender lokal.
- **D7 — Upload pipeline**: `file-type` magic bytes → tolak selain JPEG/PNG/WebP, tolak > 5 MB & dimensi > 6000 px → sharp re-encode ke WebP 1600w & 640w, strip metadata → simpan dengan nama UUID di volume `MEDIA_ROOT` → disajikan lewat `/media/[...key]` dengan regex key ketat + `Cache-Control: immutable`.
- **D8 — Tanpa optimasi gambar runtime**: upload sudah menghasilkan varian WebP berukuran tetap → `next/image` diset `unoptimized`, markup memakai `<img srcset>`. Menghapus ketergantungan sharp saat request, menghemat CPU VPS, dan menghilangkan `/_next/image` dari permukaan serangan.
- **D9 — WA link dibuat di server** dari template admin (`{brand} {product} {price} {url} {stock}`), `encodeURIComponent`, memakai `APP_URL` absolut. Tanpa JavaScript → tetap jalan di browser lama & SEO-friendly.
- **D10 — Soft delete + audit log**: hapus produk = set `deleted_at`, ada tab Sampah untuk restore; audit log menyimpan snapshot before/after. Operasi multi-tabel (produk + foto) dibungkus `db.transaction()`.
- **D11 — CSP hybrid**: `/admin/*` → nonce + `strict-dynamic`; publik → CSP ketat tanpa nonce (supaya tetap statis/cepat), `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, `form-action 'self'`, `img-src` allowlist, tanpa `unsafe-eval` di production.
- **D12 — HSTS bertahap**: mulai `max-age=86400`, naik ke `63072000; includeSubDomains` setelah HTTPS stabil; `preload` tidak dipasang otomatis (sulit dibatalkan).
- **D13 — Rate limit lintas restart**: Better Auth `rateLimit.storage: "database"` + `customRules` ketat untuk `/sign-in/*` dan `/two-factor/*` + `ipAddressHeaders` eksplisit (Caddy adalah proxy).
- **D14 — Deploy = build image + tag + up**: `Dockerfile` multi-stage; image diberi tag `reevee:<git-sha>`; `docker compose up -d` untuk rilis; rollback = `docker compose up -d` dengan tag sebelumnya. Migrasi dijalankan sebagai langkah eksplisit sebelum app baru start.
- **D15 — Backup berlapis**: cron host → `mysqldump` via `docker exec` + arsip volume media → rotasi GFS → **restore test mingguan ke container sementara** yang memverifikasi jumlah baris → opsi salinan offsite (rclone, dikonfigurasi operator). Backup tidak pernah disimpan di direktori yang disajikan web.
- **D16 — Form kontak tanpa server storage**: submit membuka WhatsApp atau email client dengan isi terisi; tidak ada endpoint publik yang menulis ke DB, jadi tidak ada permukaan spam.
- **D17 — Build di VPS dengan pengaman swap**: preflight todo memeriksa RAM; bila < 4 GB, buat swap 2 GB sebelum build pertama. Jalur alternatif (build di CI, push ke registry, VPS hanya pull) didokumentasikan di runbook, bukan diwajibkan.

## Scope IN

- 4 halaman publik + daftar produk + detail produk, semuanya dapat diedit dari CMS.
- CMS admin: produk + galeri foto + kategori, banner, halaman (Tentang/Cara Pesan/Kontak), langkah pesan, sosial, pengaturan situs (termasuk nomor & template WA), media library, audit log, ganti password, revoke session, reset 2FA.
- Login admin (tanpa registrasi publik) + TOTP 2FA wajib + backup codes + rate limit database.
- Tombol pesan WhatsApp dengan pesan otomatis berisi nama produk.
- Hardening: header/CSP, validasi server, upload hardening, audit, secret management, dependency audit, firewall + SSH hardening, isolasi network Docker.
- Docker: Dockerfile multi-stage, compose produksi, Caddy TLS, volume persisten, healthcheck, non-root.
- Backup/restore: cron + rotasi + restore test otomatis + runbook teruji.
- Dokumentasi admin berbahasa Indonesia + runbook operator.
- Test: Playwright E2E alur kritis + Vitest unit.

## Scope OUT (Must NOT have)

- Cart, checkout, pembayaran online, ongkos kirim, kalkulasi total.
- Pengurangan stok otomatis saat pesan WA (tidak ada transaksi server; stok dikelola manual admin).
- Registrasi publik / multi-tenant / multi-toko.
- UI manajemen user bertingkat (satu role admin; tambah admin via CLI seed).
- Blog, newsletter, komentar, rating, wishlist.
- Multi-bahasa / i18n.
- WYSIWYG HTML bebas atau `dangerouslySetInnerHTML` dari input admin.
- Integrasi marketplace atau payment gateway.
- Aplikasi mobile native.
- Analytics pihak ketiga yang memuat script eksternal.
- Inbox pesan kontak di database (diputuskan: deep link saja).
- Optimasi gambar runtime `next/image` (diputuskan: varian WebP pre-generated).
- Kubernetes, load balancer, multi-node, Redis (satu VPS, tiga container).
- Object storage S3/R2 untuk media (volume lokal cukup; rclone hanya untuk backup offsite).

## Assumptions (announced defaults, reversible)

| assumption | default | reversible? |
| --- | --- | --- |
| Bahasa UI | Indonesia untuk situs & admin; kode/komentar Inggris. | Ya |
| Bentuk data produk | Multi-foto (maks 8), kategori, slug unik, deskripsi Markdown, harga integer Rupiah, stok, `is_featured`, `is_active`, `sort_order`, soft delete + trash. | Ya |
| Editor teks | Markdown, render tanpa raw HTML. | Ya |
| Strategi test | tests-after: Playwright E2E + Vitest; QA dieksekusi agent dengan bukti. | Ya |
| Sesi admin | `expiresIn` 8 jam, `updateAge` 15 menit. | Ya |
| Nomor WA | E.164 tanpa `+`, seed placeholder `628000000000` + banner peringatan di admin sampai diganti. | Ya |
| Tanpa REST API publik | Mutasi lewat Server Actions + Zod; hanya `/api/auth/*` dan `/media/*`. | Ya |
| Offsite backup | Skrip mendukung rclone; operator mengisi kredensial. Default: lokal + rotasi, offsite opsional tapi didokumentasikan sebagai wajib untuk produksi. | Ya |
| Build location | Di VPS dengan swap guard; jalur CI didokumentasikan. | Ya |

## Approval gate

status: awaiting-approval
approach: lihat D1–D17
next-action: setelah user menjawab "oke", jalankan scaffold `--clear`, lakukan Metis gap analysis, tulis todo W0–W6 + F1–F4, lalu isi TL;DR terakhir.
