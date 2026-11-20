import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { eq } from "drizzle-orm";

import { EditCategoryForm } from "@/components/admin/category-forms";
import { db } from "@/lib/db";
import { categories } from "@/lib/db/schema";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Ubah Kategori" };

export default async function EditCategoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();

  const { id } = await params;

  const [category] = await db
    .select()
    .from(categories)
    .where(eq(categories.id, id))
    .limit(1);

  if (!category) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        href="/admin/kategori"
        className="text-sm text-neutral-600 transition hover:text-neutral-900"
      >
        &larr; Kembali ke kategori
      </Link>
      <h1 className="mt-2 text-2xl font-semibold text-neutral-900">Ubah kategori</h1>
      <p className="mt-1 text-sm text-neutral-600">
        Slug saat ini: <span className="font-mono">{category.slug}</span>. Slug
        mengikuti nama dan akan berubah bila nama diubah.
      </p>

      <section className="mt-6 rounded-lg border border-neutral-200 bg-white p-4">
        <EditCategoryForm
          id={category.id}
          name={category.name}
          description={category.description ?? ""}
          sortOrder={category.sortOrder}
        />
      </section>
    </div>
  );
}
