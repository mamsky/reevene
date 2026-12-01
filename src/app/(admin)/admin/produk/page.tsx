import type { Metadata, Route } from "next";
import Link from "next/link";

import {
  getProductForEdit,
  listCategoryOptions,
  listProducts,
} from "@/app/actions/products";
import {
  PRODUCT_STATUS_FILTERS,
  parseSortKey,
  parseStatusFilter,
  type ProductStatusFilter,
} from "@/app/actions/product-state";
import { DeleteProductButton } from "@/components/admin/delete-product-button";
import { ProductModals } from "@/components/admin/product-modals";
import { discountLabel, effectivePrice, hasDiscount } from "@/lib/discount";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Produk" };

type SearchParams = Promise<{
  q?: string;
  kategori?: string;
  status?: string;
  sort?: string;
  page?: string;
  dipulihkan?: string;
}>;

const STATUS_LABELS: Record<ProductStatusFilter, string> = {
  aktif: "Aktif",
  nonaktif: "Nonaktif",
  habis: "Habis",
};

function buildQuery(
  base: Record<string, string | undefined>,
  patch: Record<string, string | undefined>,
): Route {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...base, ...patch })) {
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `/admin/produk?${query}` : "/admin/produk";
}

async function loadProductForModal(productId: string) {
  "use server";
  const found = await getProductForEdit(productId);
  if (!found) return null;
  return {
    product: {
      id: found.product.id,
      name: found.product.name,
      slug: found.product.slug,
      description: found.product.description,
      price: found.product.price,
      discountType: found.product.discountType,
      discountValue: found.product.discountValue,
      stock: found.product.stock,
      categoryId: found.product.categoryId,
      isFeatured: found.product.isFeatured,
      isActive: found.product.isActive,
      sortOrder: found.product.sortOrder,
      sizes: found.product.sizes,
    },
    images: found.images.map((image) => ({
      id: image.id,
      storageKey: image.storageKey,
      alt: image.alt,
    })),
  };
}

export default async function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();

  const params = await searchParams;
  const search = params.q?.trim() ?? "";
  const categoryId = params.kategori ?? "";
  const status = parseStatusFilter(params.status);
  const sort = parseSortKey(params.sort);
  const page = Number(params.page ?? 1) || 1;

  const [result, categories] = await Promise.all([
    listProducts({ search, categoryId, status, sort, page }),
    listCategoryOptions(),
  ]);

  const queryBase = {
    q: search || undefined,
    kategori: categoryId || undefined,
    status,
    sort: sort === "diperbarui" ? undefined : sort,
  };

  return (
    <div className="mx-auto max-w-6xl">
      {params.dipulihkan ? (
        <p
          role="status"
          data-testid="product-notice"
          className="mb-4 rounded border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          &quot;{params.dipulihkan}&quot; dipulihkan.
        </p>
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Produk</h1>
          <p className="mt-1 text-sm text-neutral-600">
            {result.total} produk terdaftar. Klik nama produk untuk mengubahnya.
          </p>
        </div>
        <ProductModals categories={categories} loadProduct={loadProductForModal} />
      </div>

      <form
        method="get"
        action="/admin/produk"
        className="mt-6 grid gap-3 rounded-lg border border-neutral-200 bg-white p-4 sm:grid-cols-[1fr_12rem_10rem_auto]"
      >
        <div>
          <label htmlFor="product-search" className="block text-xs font-medium text-neutral-600">
            Cari nama
          </label>
          <input
            id="product-search"
            name="q"
            defaultValue={search}
            data-testid="product-search"
            placeholder="Contoh: kaos"
            className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
          />
        </div>
        <div>
          <label
            htmlFor="product-category-filter"
            className="block text-xs font-medium text-neutral-600"
          >
            Kategori
          </label>
          <select
            id="product-category-filter"
            name="kategori"
            defaultValue={categoryId}
            className="mt-1 w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
          >
            <option value="">Semua</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor="product-status-filter"
            className="block text-xs font-medium text-neutral-600"
          >
            Status
          </label>
          <select
            id="product-status-filter"
            name="status"
            defaultValue={status ?? ""}
            className="mt-1 w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
          >
            <option value="">Semua</option>
            {PRODUCT_STATUS_FILTERS.map((value) => (
              <option key={value} value={value}>
                {STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end gap-2">
          <button
            type="submit"
            className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
          >
            Terapkan
          </button>
          <Link
            href="/admin/produk"
            className="rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-50"
          >
            Reset
          </Link>
        </div>
      </form>

      <section className="mt-4 overflow-x-auto rounded-lg border border-neutral-200 bg-white">
        <table className="w-full min-w-4xl text-left text-sm" data-testid="product-table">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-xs tracking-wide text-neutral-500 uppercase">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                Foto
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                <Link href={buildQuery(queryBase, { sort: "nama", page: undefined })}>Nama</Link>
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Kategori
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                <Link href={buildQuery(queryBase, { sort: "harga", page: undefined })}>Harga</Link>
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                <Link href={buildQuery(queryBase, { sort: "stok", page: undefined })}>Stok</Link>
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Status
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {result.rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-neutral-500">
                  Tidak ada produk yang cocok.
                </td>
              </tr>
            ) : (
              result.rows.map((row) => (
                <tr key={row.id} data-testid={`product-row-${row.slug}`}>
                  <td className="px-3 py-2">
                    {row.primaryKey ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`/media/${row.primaryKey}`}
                        alt=""
                        className="size-10 rounded object-cover"
                      />
                    ) : (
                      <span className="flex size-10 items-center justify-center rounded bg-neutral-100 text-[10px] text-neutral-400">
                        —
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      data-edit-product={row.id}
                      data-testid={`edit-product-${row.slug}`}
                      className="text-left font-medium text-neutral-900 underline-offset-2 hover:underline"
                    >
                      {row.name}
                    </button>
                    <p className="font-mono text-xs text-neutral-500">/{row.slug}</p>
                  </td>
                  <td className="px-3 py-2 text-neutral-700">{row.categoryName ?? "—"}</td>
                  <td className="px-3 py-2 tabular-nums text-neutral-800">
                    {hasDiscount(row) ? (
                      <span className="flex flex-col">
                        <span className="font-semibold">{formatRupiah(effectivePrice(row))}</span>
                        <span className="text-xs text-neutral-500 line-through">
                          {formatRupiah(row.price)}
                        </span>
                        <span className="mt-0.5 w-fit rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-900">
                          -{discountLabel(row)}
                        </span>
                      </span>
                    ) : (
                      formatRupiah(row.price)
                    )}
                  </td>
                  <td className="px-3 py-2 tabular-nums text-neutral-800">{row.stock}</td>
                  <td className="px-3 py-2">
                    <span className="flex flex-wrap gap-1">
                      {row.stock === 0 ? (
                        <span
                          data-testid="badge-habis"
                          className="rounded bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700"
                        >
                          Habis
                        </span>
                      ) : null}
                      {row.isActive ? (
                        <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                          Aktif
                        </span>
                      ) : (
                        <span className="rounded bg-neutral-200 px-2 py-0.5 text-[11px] font-medium text-neutral-700">
                          Nonaktif
                        </span>
                      )}
                      {row.isFeatured ? (
                        <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                          Unggulan
                        </span>
                      ) : null}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-edit-product={row.id}
                        className="rounded border border-neutral-300 px-2 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                      >
                        Ubah
                      </button>
                      <DeleteProductButton id={row.id} slug={row.slug} name={row.name} />
                    </div>
                    <p className="mt-1 text-[11px] text-neutral-400">
                      {formatDateTimeId(row.updatedAt)}
                    </p>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <nav
        aria-label="Paginasi produk"
        className="mt-4 flex items-center justify-between text-sm text-neutral-600"
        data-testid="product-pagination"
      >
        <p>
          Halaman {result.page} dari {result.pageCount} · {result.total} produk
        </p>
        <div className="flex gap-2">
          {result.page > 1 ? (
            <Link
              href={buildQuery(queryBase, { page: String(result.page - 1) })}
              className="rounded border border-neutral-300 px-3 py-1.5 hover:bg-neutral-50"
            >
              Sebelumnya
            </Link>
          ) : null}
          {result.page < result.pageCount ? (
            <Link
              href={buildQuery(queryBase, { page: String(result.page + 1) })}
              data-testid="pagination-next"
              className="rounded border border-neutral-300 px-3 py-1.5 hover:bg-neutral-50"
            >
              Berikutnya
            </Link>
          ) : null}
        </div>
      </nav>
    </div>
  );
}
