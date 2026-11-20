import type { Metadata } from "next";

export const metadata: Metadata = { title: "Produk" };

export default function AdminProductsPage() {
  return (
    <div>
      <h1 className="text-2xl font-semibold text-neutral-900">Produk</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Daftar produk akan tersedia di sini.
      </p>
    </div>
  );
}
