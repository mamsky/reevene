---
slug: reevee-catalog-cms
status: drafting
intent: clear
review_required: false
pending-action: write .omo/plans/reevee-catalog-cms.md
approach: Next.js 16.4 (App Router, TS strict) + MySQL 8.4 via Drizzle ORM; public catalog site 100% content-driven; admin CMS with Better Auth (no signup, admin role, rate-limited) + Zod-validated Server Actions; WhatsApp order link generated server-side from an admin-editable template; security hardening (CSP nonce on /admin, strict headers, magic-byte upload validation + sharp re-encode, audit log, backup/restore) baked in as first-class todos.
---

# Draft: reevee-catalog-cms

## Affected user and ideal state

**Affected users (3):**

1. **Pembeli / visitor** — datang dari link Instagram/TikTok/WA, 80%+ dari HP Android mid-range di jaringan seluler. Hari ini: tidak ada situs sama sekali. Setelah: buka link, lihat produk + harga + stok, tekan satu tombol, langsung masuk WhatsApp dengan pesan yang sudah berisi nama produk.
2. **Admin / pemilik usaha** — non-teknis, pakai HP atau laptop. Hari ini: tidak ada cara mengubah konten tanpa developer. Setelah: login, ubah banner/teks/kontak/nomor WA, tambah-edit-hapus produk beserta foto/harga/stok, perubahan langsung terlihat di situs.
3. **Developer / operator (kamu)** — deploy, backup, restore, update dependency. Hari ini: repo kosong. Setelah: satu perintah deploy, backup harian otomatis, runbook restore yang sudah diuji, dan tidak ada secret di git.

| Row | Statement | Reason |
| --- | --- | --- |
| IS-1 | Halaman beranda (banner, produk unggulan, daftar produk) tampil < 2,5 s LCP di HP mid-range 4G, tanpa layout shift. | Mayoritas trafik dari referral sosial di mobile; halaman lambat = pesanan hilang. |
| IS-2 | Setiap kartu produk menampilkan foto, nama, harga terformat Rupiah, dan status stok; produk habis ditandai jelas dan tombol pesannya nonaktif. | Mencegah chat WA sia-sia dan pembeli kecewa. |
| IS-3 | Menekan "Pesan via WA" membuka WhatsApp dengan pesan terisi otomatis: nama produk (+ harga + link produk). Pembeli tinggal kirim. | Menghilangkan friksi mengetik = konversi naik. |
| IS-4 | Halaman Tentang, Cara Pesan, dan Kontak menampilkan konten yang ditulis admin (teks, langkah, alamat, peta, sosial), bukan string hardcoded. | Pemilik bisa ganti info bisnis tanpa developer. |
| IS-5 | Admin login di /admin dengan email+password via HTTPS; kredensial salah tidak membocorkan apakah email terdaftar; percobaan berulang dibatasi. | Pintu satu-satunya ke CMS harus tahan brute force. |
| IS-6 | Admin bisa tambah/edit/hapus produk (foto, harga, stok, deskripsi) dan perubahan langsung tampil di situs publik tanpa rebuild dan tanpa data basi. | Stok diubah harian; data basi = pesanan salah. |
| IS-7 | Upload foto menolak non-gambar, file kebesaran, SVG/HTML yang menyamar sebagai gambar; foto yang diterima di-re-encode dan disajikan dengan header aman. | Upload adalah vektor RCE/XSS nomor satu di aplikasi CMS. |
| IS-8 | Setiap aksi mutasi admin divalidasi di server, diotorisasi di server, dan tercatat di audit log (aktor + waktu + before/after). | Cek di client bisa dilewati; log memungkinkan deteksi penyalahgunaan. |
| IS-9 | Kalau admin mengosongkan sebuah seksi, situs publik menyembunyikan seksi itu atau memakai placeholder — bukan menampilkan "undefined" atau error 500. | Editor non-teknis pasti akan meninggalkan field kosong. |
| IS-10 | Situs mengirim security header ketat (CSP, HSTS, nosniff, frame-ancestors), tidak mengirim X-Powered-By, dan tidak ada secret di bundle client maupun di git. | Memblokir kelas serangan otomatis yang paling umum dan kebocoran kredensial. |
| IS-11 | Operator bisa memulihkan seluruh situs (DB + gambar) dari backup terdokumentasi < 30 menit, dan men-deploy versi baru tanpa edit DB manual. | Host down / ransomware / salah hapus tidak boleh fatal. |
| IS-12 | Admin yang berhenti bisa dicabut aksesnya seketika (revoke semua session + ganti password). | Pergantian staf adalah sumber kebocoran kredensial paling umum di UMKM. |

| Row | Difference vs today | Reason | Closed by |
| --- | --- | --- | --- |
| GAP-1 | Belum ada aplikasi, belum ada halaman publik. | Tidak ada kanal katalog mandiri. | W0–W4 |
| GAP-2 | Belum ada model produk (foto/harga/stok) maupun status habis. | Tidak ada sumber data produk. | W0.3, W2.11–W2.14 |
| GAP-3 | Belum ada nomor WA, template pesan, atau tombol pesan. | Tidak ada jalur konversi ke WhatsApp. | W2.16, W4.29 |
| GAP-4 | Belum ada penyimpanan konten yang bisa diedit admin. | Semua konten akan hardcoded. | W0.3, W2.16–W3.21 |
| GAP-5 | Belum ada autentikasi, session, atau pembatasan percobaan login. | /admin akan terbuka atau tidak ada sama sekali. | W1.6–W1.9 |
| GAP-6 | Belum ada CRUD produk maupun invalidasi tampilan publik. | Admin tidak bisa mengelola katalog. | W2.10–W2.15, W4.24–W4.25 |
| GAP-7 | Belum ada jalur upload, validasi tipe file, atau pipeline re-encode. | Upload mentah = risiko RCE/XSS. | W2.13, W5.35 |
| GAP-8 | Belum ada validasi server, otorisasi per-aksi, atau audit log. | Server Actions tanpa guard = IDOR/privilege escalation. | W1.7, W2.10–W2.16, W5.32, W5.34 |
| GAP-9 | Belum ada strategi fallback untuk konten kosong. | Situs akan menampilkan "undefined" saat field dikosongkan. | W4.22–W4.28 |
| GAP-10 | Belum ada security header, CSP, atau manajemen secret. | Eksposur XSS/clickjacking/kebocoran env. | W5.31, W5.36 |
| GAP-11 | Belum ada Dockerfile, compose, backup, atau runbook restore. | Tidak ada jalan deploy maupun pemulihan. | W6.37–W6.40 |
| GAP-12 | Belum ada UI revoke session / ganti password. | Akun admin tidak bisa diamankan saat staf keluar. | W1.8 |

## Components (topology ledger)

| id | Outcome (one line) | Status | Evidence path |
| --- | --- | --- | --- |
| C1 | Fondasi & data layer: Next.js 16.4 + TS strict + Tailwind v4, env tervalidasi, MySQL 8.4 via Drizzle, migrasi + seed idempoten. | active | `src/lib/db/`, `drizzle/`, `src/env.ts` |
| C2 | Situs publik content-driven: Beranda, Tentang, Cara Pesan, Kontak, daftar & detail produk, SEO, graceful-empty. | active | `src/app/(public)/` |
| C3 | Alur pesan WhatsApp: template admin-editable, placeholder produk, tombol server-rendered, status habis. | active | `src/lib/whatsapp.ts`, `src/components/wa-order-button.tsx` |
| C4 | Autentikasi admin: Better Auth (signup dimatikan, role admin, rate limit, cookie aman, sesi 8 jam, revoke, ganti password, [opsional] TOTP 2FA). | active | `src/lib/auth.ts`, `src/app/api/auth/[...all]/route.ts` |
| C5 | CMS admin: shell, CRUD produk + galeri foto, kategori, banner, halaman, langkah pesan, sosial, pengaturan situs, media library, audit log. | active | `src/app/(admin)/admin/`, `src/app/actions/` |
| C6 | Keamanan & operasi: CSP/header, validasi upload, rate limit, audit, Docker + Caddy TLS, backup/restore, runbook, E2E. | active | `src/proxy.ts`, `next.config.ts`, `docker-compose.prod.yml`, `scripts/`, `e2e/` |

## Open assumptions (announced defaults)

| assumption | adopted default | rationale | reversible? |
| --- | --- | --- | --- |
| Bahasa UI | Bahasa Indonesia untuk situs publik dan admin; kode & komentar Inggris. | User menulis dalam Indonesia; audiens UMKM lokal. | Ya |
| Bentuk data produk | Multi-foto (maks 8), kategori, slug unik, deskripsi Markdown, harga integer Rupiah, stok, `is_featured`, `is_active`, `sort_order`, soft delete + trash restore. | Katalog nyata butuh ini; permintaan literal hanya "foto, harga, stok" — ideal state lebih besar dan itu yang direncanakan. | Ya (tambah kolom murah) |
| Editor teks panjang | Markdown + render tanpa raw HTML. | WYSIWYG HTML butuh sanitizer; Markdown menutup jalur XSS stored. | Ya |
| Harga | `int unsigned` Rupiah (tanpa desimal), format `Intl.NumberFormat('id-ID')`. | Menghindari galat floating point pada uang. | Ya |
| Strategi test | tests-after: Playwright E2E untuk alur kritis + Vitest untuk logika murni; QA dieksekusi agent dengan bukti. | Waktu implementasi wajar, tetap menutup regresi alur uang/auth. | Ya |
| Caching | Tanpa Cache Components; halaman publik SSR ringan (query MySQL lokal ~1 ms). | Menjamin IS-6 (selalu segar setelah edit) dan menghindari churn API cache Next 16.4. | Ya |
| Session admin | `expiresIn` 8 jam, `updateAge` 15 menit, cookie httpOnly+secure+sameSite=lax. | Satu hari kerja; sesi tidak menggantung selamanya. | Ya |
| Nomor WA | Disimpan E.164 tanpa "+" (`628...`), seed placeholder `628000000000` + banner peringatan di admin sampai diganti. | Link WA butuh format pasti; placeholder mencegah link rusak diam-diam. | Ya |
| Tanpa REST API publik | Semua mutasi lewat Server Actions + Zod; hanya `/api/auth/*` dan `/media/*` sebagai route handler. | Permukaan serangan lebih kecil, CSRF origin check bawaan. | Ya |

## Findings (cited)

1. **Next.js 16 mengganti `middleware.ts` → `proxy.ts`** (runtime Node.js, `runtime` config dilarang). — nextjs.org/blog/next-16; nextjs.org/docs/app/guides/upgrading/version-16
2. **Versi stabil saat ini: 16.4.x LTS**; patch terbaru `v16.4.6` (2026-11-09). Security release Nov 2026 memperbaiki isu high severity di `v16.4.5` → **pin `next@>=16.4.6`**. — github.com/vercel/next.js/releases/tag/v16.4.6; nextjs.org/blog/november-2026-security-release
3. **Cache Components aktif default untuk app baru di 16.4** dan menjadi default di 17. Kami sengaja **tidak** mengaktifkannya (lihat asumsi caching). — nextjs.org/blog/next-16-4
4. **Nonce CSP memaksa dynamic rendering di semua halaman, menonaktifkan static optimization/ISR, dan tidak kompatibel dengan PPR.** Karena itu nonce hanya dipakai di `/admin/*`; halaman publik memakai CSP ketat tanpa nonce. — nextjs.org/docs/app/guides/content-security-policy; OWASP Nextjs_Security_Cheat_Sheet
5. **Server Actions punya proteksi bawaan**: cek `Origin` vs `Host`, body limit 1 MB, action ID terenkripsi, dead-code elimination; multi-instance butuh `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` stabil. — nextjs.org/docs/app/guides/server-actions (Security)
6. **Server Action tetap wajib cek auth di dalam action**, bukan hanya di proxy. Proxy bisa dilewati/berubah perilakunya (pelajaran CVE middleware bypass). — nextjs.org/docs/app/api-reference/directives/use-server
7. **Better Auth**: cookie default `httpOnly`, `secure` di production, `sameSite=lax`; rate limit endpoint auth 3 req/10 s; `disableSignUp` tersedia; plugin admin memberi role `admin`/`user` + revoke session. — better-auth.com docs (cookies, rate-limit, admin plugin)
8. **Drizzle + MySQL**: `mysql2` pool → `drizzle({ client })`, `drizzle-kit generate`/`migrate`, `db.transaction()`. — drizzle-orm docs (get-started-mysql, migrations, transactions)
9. **Upload tidak boleh ke `public/` atau disk serverless**: filesystem Vercel read-only, `public/` hanya dibaca saat build, body function dibatasi 4,5 MB. Di VPS, disk bertahan tetapi tetap butuh volume terpisah dari image Docker. — vercel.com/kb/guide/how-to-upload-and-store-files-with-vercel; github.com/vercel/next.js/discussions/50014
10. **Validasi tipe file harus dari magic bytes, bukan `file.type`** (`file-type`), plus re-encode (sharp) untuk membuang payload yang menempel. — cadence.withremote.ai/blog/file-uploads-nextjs
11. **Deploy**: Vercel Hobby melarang penggunaan komersial; VPS memberi biaya tetap + MySQL lokal + disk upload; cPanel/Passenger rapuh untuk Next.js SSR (memory limit, Node lama). — khadka-manish.com.np/blog/deploy-nextjs-vercel-vps-cpanel; domainindia.com/support/kb/deploying-nextjs-shared-vs-vps
12. **Repo saat ini kosong** (0 entri) → greenfield, tidak ada konvensi internal yang perlu diikuti; app menempati root repo.

## Decisions (with rationale)

- **D1 — Stack**: Next.js 16.4.x LTS + TypeScript `strict` + React 19.3 + Tailwind v4 + Drizzle ORM + `mysql2` + MySQL 8.4 LTS + Zod + Better Auth + sharp + `file-type`. Tanpa UI library berat (form admin pakai elemen native + Tailwind) → dependency & supply-chain surface minimal.
- **D2 — Semua konten dari DB**: banner, produk, kategori, halaman, langkah pesan, sosial, dan pengaturan situs punya tabel sendiri (bukan satu blob JSON) supaya tervalidasi tipe dan bisa diurutkan.
- **D3 — Otorisasi berlapis**: `proxy.ts` hanya gate kasar (redirect cepat); setiap Server Action dan layout admin memanggil `requireAdmin()` yang membaca session dari cookie. Tidak ada `userId`/`role` yang diterima sebagai parameter dari client.
- **D4 — Upload pipeline**: `file-type` magic bytes → tolak selain JPEG/PNG/WebP, tolak > 5 MB & dimensi > 6000 px → sharp re-encode ke WebP (1600w & 640w), strip metadata → simpan dengan nama UUID di volume `MEDIA_ROOT` → disajikan lewat `/media/[...key]` dengan key regex ketat + `Cache-Control: immutable`.
- **D5 — WA link dibuat di server** dari template admin (`{brand} {product} {price} {url} {stock}`), `encodeURIComponent`, memakai URL absolut dari `APP_URL`. Tanpa JavaScript → tetap jalan di browser lama & SEO-friendly.
- **D6 — Soft delete + audit log**: hapus produk = set `deleted_at`, ada tab Sampah untuk restore; audit log menyimpan snapshot before/after sehingga purge masih bisa ditelusuri.
- **D7 — CSP hybrid**: `/admin/*` → nonce + `strict-dynamic`; publik → `'unsafe-inline'` untuk script (kebutuhan hidrasi Next) tetapi `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, `form-action 'self'`, `img-src` allowlist, tanpa `unsafe-eval` di production.
- **D8 — HSTS bertahap**: mulai `max-age=86400`, naik ke `63072000; includeSubDomains` setelah HTTPS semua subdomain terbukti stabil.

## Scope IN

- 4 halaman publik + daftar produk + detail produk, semuanya dapat diedit dari CMS.
- CMS admin: produk + galeri foto + kategori, banner, halaman (Tentang/Cara Pesan/Kontak), langkah pesan, sosial, pengaturan situs (termasuk nomor & template WA), media library, audit log, ganti password + revoke session.
- Login admin (tanpa registrasi publik), rate limit, [opsional] TOTP 2FA.
- Tombol pesan WhatsApp dengan pesan otomatis berisi nama produk.
- Hardening: header/CSP, validasi server, upload hardening, audit, secret management, dependency audit.
- Deployment (sesuai jawaban Q1), backup/restore, runbook, dokumentasi admin berbahasa Indonesia.
- Test: Playwright E2E alur kritis + Vitest unit.

## Scope OUT (Must NOT have)

- Cart, checkout, pembayaran online, ongkos kirim, kalkulasi total.
- Pengurangan stok otomatis saat pesan WA (tidak ada transaksi server; stok dikelola manual admin).
- Registrasi publik / multi-tenant / multi-toko.
- UI manajemen user bertingkat (hanya satu role admin; tambah admin via CLI/seed).
- Blog, newsletter, komentar, rating, wishlist.
- Multi-bahasa / i18n.
- WYSIWYG HTML bebas atau `dangerouslySetInnerHTML` dari input admin.
- Integrasi marketplace (Tokopedia/Shopee) atau payment gateway.
- Aplikasi mobile native.
- Analytics pihak ketiga yang memuat script eksternal (bisa ditambah nanti via CSP allowlist).

## Open questions

1. **Target deploy** — VPS+Docker / Vercel+MySQL terkelola / cPanel. Menentukan storage gambar, connection pooling, dan todo operasi.
2. **Form kontak** — tanpa email server (buka WA/email client) / inbox di CMS + notifikasi email / tanpa form.
3. **2FA admin** — TOTP wajib / password kuat + rate limit saja.

## Approval gate

status: drafting

<!-- Saat semua jawaban masuk: set status: awaiting-approval, tulis approach final, sajikan brief, lalu tunggu okay eksplisit. -->
