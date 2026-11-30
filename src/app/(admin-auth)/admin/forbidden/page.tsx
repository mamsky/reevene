import Link from "next/link";

export default function ForbiddenPage() {
  return (
    <main className="p-8">
      <h1 className="text-2xl font-semibold text-neutral-900">403 — Akses ditolak</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Akun Anda tidak memiliki peran admin untuk membuka halaman ini.
      </p>
      <Link
        className="mt-6 inline-block text-sm font-medium text-neutral-900 underline"
        href="/"
      >
        Kembali ke beranda
      </Link>
    </main>
  );
}
