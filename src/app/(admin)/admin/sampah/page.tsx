import type { Metadata } from "next";

import { PurgeProductForm, RestoreProductForm } from "@/components/admin/trash-forms";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import { requireAdmin } from "@/lib/session";
import { listTrashedProducts } from "@/app/actions/products";

export const metadata: Metadata = { title: "Sampah" };

export default async function SampahPage({
  searchParams,
}: {
  searchParams: Promise<{ dihapus?: string; "dihapus-permanen"?: string }>;
}) {
  await requireAdmin();
  const [{ rows, total }, params] = await Promise.all([
    listTrashedProducts(),
    searchParams,
  ]);

  const notice = params.dihapus
    ? `"${params.dihapus}" dipindahkan ke sampah.`
    : params["dihapus-permanen"]
      ? `"${params["dihapus-permanen"]}" dihapus permanen.`
      : null;

  return (
    <div className="space-y-6">
      {notice ? (
        <p
          role="status"
          data-testid="trash-notice"
          className="rounded border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {notice}
        </p>
      ) : null}
      <header>
        <h1 className="text-2xl font-semibold text-neutral-900">Sampah</h1>
        <p className="mt-1 text-sm text-neutral-600">
          {total === 0
            ? "Tidak ada produk di sampah."
            : `${total} produk di sampah. Produk di sini tidak tampil di katalog publik.`}
        </p>
      </header>

      {rows.length === 0 ? (
        <p
          data-testid="trash-empty"
          className="rounded border border-dashed border-neutral-300 px-4 py-10 text-center text-sm text-neutral-500"
        >
          Sampah kosong.
        </p>
      ) : (
        <div className="overflow-x-auto rounded border border-neutral-200 bg-white">
          <table data-testid="trash-table" className="w-full text-left text-sm">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="px-4 py-3 font-medium">Nama</th>
                <th className="px-4 py-3 font-medium">Harga</th>
                <th className="px-4 py-3 font-medium">Stok</th>
                <th className="px-4 py-3 font-medium">Gambar</th>
                <th className="px-4 py-3 font-medium">Dihapus</th>
                <th className="px-4 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  data-testid={`trash-row-${row.slug}`}
                  className="border-b border-neutral-100 last:border-0"
                >
                  <td className="px-4 py-3">
                    <span className="font-medium text-neutral-900">{row.name}</span>
                    <span className="block font-mono text-xs text-neutral-500">{row.slug}</span>
                  </td>
                  <td className="px-4 py-3 tabular-nums text-neutral-700">
                    {formatRupiah(row.price)}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-neutral-700">{row.stock}</td>
                  <td className="px-4 py-3 tabular-nums text-neutral-700">{row.imageCount}</td>
                  <td className="px-4 py-3 text-neutral-600">{formatDateTimeId(row.deletedAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-2">
                      <RestoreProductForm id={row.id} name={row.name} />
                      <PurgeProductForm id={row.id} name={row.name} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
