import type { Metadata } from "next";
import Link from "next/link";

import { asc, count, eq } from "drizzle-orm";

import {
  CreateCategoryForm,
  DeleteCategoryForm,
} from "@/components/admin/category-forms";
import { db } from "@/lib/db";
import { categories, products } from "@/lib/db/schema";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Kategori" };

export default async function CategoriesPage() {
  await requireAdmin();

  const rows = await db
    .select({
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
      description: categories.description,
      sortOrder: categories.sortOrder,
      productCount: count(products.id),
    })
    .from(categories)
    .leftJoin(products, eq(products.categoryId, categories.id))
    .groupBy(categories.id)
    .orderBy(asc(categories.sortOrder), asc(categories.name));

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-semibold text-neutral-900">Kategori</h1>
      <p className="mt-1 text-sm text-neutral-600">
        Kelompokkan produk. Kategori yang masih dipakai tidak bisa dihapus.
      </p>

      <section className="mt-6 rounded-lg border border-neutral-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-neutral-900">Tambah kategori</h2>
        <div className="mt-3">
          <CreateCategoryForm />
        </div>
      </section>

      <section className="mt-6 overflow-hidden rounded-lg border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm" data-testid="category-table">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-xs tracking-wide text-neutral-500 uppercase">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">Nama</th>
              <th scope="col" className="px-4 py-2 font-medium">Slug</th>
              <th scope="col" className="px-4 py-2 font-medium">Urutan</th>
              <th scope="col" className="px-4 py-2 font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-neutral-500">
                  Belum ada kategori.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} data-testid={`category-row-${row.id}`}>
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/kategori/${row.id}`}
                      className="font-medium text-neutral-900 underline-offset-2 hover:underline"
                    >
                      {row.name}
                    </Link>
                    {row.description ? (
                      <p className="mt-0.5 text-xs text-neutral-500">{row.description}</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-neutral-600">{row.slug}</td>
                  <td className="px-4 py-3 text-neutral-600">{row.sortOrder}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-4">
                      <Link
                        href={`/admin/kategori/${row.id}`}
                        className="text-sm font-medium text-neutral-700 transition hover:text-neutral-900"
                      >
                        Ubah
                      </Link>
                      <DeleteCategoryForm
                        id={row.id}
                        name={row.name}
                        productCount={Number(row.productCount)}
                      />
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
