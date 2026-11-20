# Reevene — Katalog & CMS

Situs katalog produk dengan panel admin (CMS) untuk mengelola produk, foto, banner, halaman, dan nomor WhatsApp tujuan pemesanan.

## Prasyarat

- Node.js 22+
- MySQL 8.4
- Docker (untuk database lokal)

## Memulai

```bash
npm install
cp .env.example .env    # lalu isi nilainya
npm run db:migrate
npm run db:seed
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000).

## Database

Tiga perintah, dijalankan dengan urutan ini. Urutannya penting.

| Perintah | Kapan dijalankan | Yang dilakukan |
| --- | --- | --- |
| `npm run db:generate` | **Hanya saat development**, setelah mengubah `src/lib/db/schema.ts` | Membaca schema Drizzle dan menulis file SQL baru ke `drizzle/`. Tidak menyentuh database. |
| `npm run db:migrate` | **Setiap environment**, setiap kali ada file migrasi baru | Menjalankan migrasi yang belum diterapkan ke database. Aman dijalankan berulang: migrasi yang sudah lewat dicatat di tabel `__drizzle_migrations` dan dilewati. |
| `npm run db:seed` | **Hanya saat boot pertama** | Mengisi data awal: akun admin, pengaturan situs, tiga halaman, langkah pemesanan, tautan sosial, kategori contoh, dan enam produk contoh. Idempoten. |

Alur lengkap dari nol:

```bash
npm run db:generate   # hanya jika drizzle/ belum ada isinya
npm run db:migrate    # wajib, di setiap environment
npm run db:seed       # sekali, saat database masih kosong
```

`db:migrate` dipanggil eksplisit sebagai langkah sebelum aplikasi dijalankan — bukan saat `next build` dan bukan saat modul di-import. `drizzle-kit push` tidak dipakai di production karena ia menyamakan schema secara langsung tanpa mencatat riwayat migrasi.

### Charset dan collation

Semua tabel memakai `utf8mb4` / `utf8mb4_0900_ai_ci`. Drizzle 0.45 belum punya opsi charset/collation di level tabel ([issue #638](https://github.com/drizzle-team/drizzle-orm/issues/638)), jadi pinning-nya dilakukan lewat migrasi SQL manual `drizzle/0001_explicit_utf8mb4.sql` agar tidak bergantung pada default server. Migrasi itu harus tetap ada.

### Mengubah schema

1. Ubah `src/lib/db/schema.ts`.
2. `npm run db:generate` — periksa SQL yang dihasilkan di `drizzle/` sebelum commit.
3. `npm run db:migrate` — terapkan ke database lokal.
4. Commit file schema **dan** file migrasi barunya.

## Perintah lain

| Perintah | Keterangan |
| --- | --- |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run test` | Unit test (Vitest) |
| `npm run test:integration` | Test integrasi dengan database |
| `npm run test:e2e` | Test end-to-end (Playwright) |
| `npm run build` | Build production |

## Variabel environment

Semua variabel dibaca dan divalidasi sekali di `src/env.ts` saat boot. Jika ada yang tidak valid, aplikasi berhenti dengan pesan yang menyebutkan key mana yang salah. Lihat `.env.example` untuk daftar lengkap beserta komentarnya.
