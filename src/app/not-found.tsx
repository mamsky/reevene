import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <p className="text-sm font-semibold tracking-widest text-neutral-400">404</p>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight text-neutral-900">
        Halaman tidak ditemukan
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-neutral-600">
        Alamat yang Anda buka tidak ada, atau halamannya sudah dipindahkan. Silakan kembali ke
        beranda untuk melihat produk kami.
      </p>
      <Link
        href="/"
        data-testid="not-found-home"
        className="mt-8 rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800"
      >
        Kembali ke beranda
      </Link>
    </main>
  );
}
