"use server";

import { count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { categories, products } from "@/lib/db/schema";
import { requireAdmin } from "@/lib/session";
import { slugify } from "@/lib/slug";
import { categorySchema } from "@/lib/validation/category";
import { readId } from "@/lib/validation/shared";

import type { CategoryActionState } from "./category-state";

const categoryFormSchema = categorySchema.omit({ slug: true });

function revalidateCategorySurfaces(): void {
  revalidatePath("/admin/kategori");
  revalidatePath("/produk");
  revalidatePath("/");
}

function firstIssue(error: { issues: { message: string }[] }): string {
  return error.issues[0]?.message ?? "Data kategori tidak valid.";
}

/**
 * Rejects a slug collision instead of silently suffixing it: a renamed category
 * must not quietly move its public URL to `kategori-2`.
 */
async function isSlugTaken(slug: string, excludeId?: string): Promise<boolean> {
  const rows = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.slug, slug))
    .limit(1);

  const existing = rows[0];
  if (!existing) return false;

  return existing.id !== excludeId;
}

export async function createCategory(
  _previous: CategoryActionState,
  formData: FormData,
): Promise<CategoryActionState> {
  await requireAdmin();

  const parsed = categoryFormSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    sortOrder: Number(formData.get("sortOrder") ?? 0),
  });

  if (!parsed.success) {
    return { status: "error", message: firstIssue(parsed.error) };
  }

  const slug = slugify(parsed.data.name) || "kategori";

  if (await isSlugTaken(slug)) {
    return { status: "error", message: "Slug sudah dipakai.", code: "SLUG_TAKEN" };
  }

  const id = crypto.randomUUID();

  await db.insert(categories).values({
    id,
    name: parsed.data.name,
    slug,
    description: parsed.data.description,
    sortOrder: parsed.data.sortOrder,
  });

  await recordAudit({
    action: "category.create",
    entityType: "category",
    entityId: id,
    after: {
      name: parsed.data.name,
      slug,
      description: parsed.data.description,
      sortOrder: parsed.data.sortOrder,
    },
  });

  revalidateCategorySurfaces();

  return {
    status: "success",
    message: `Kategori "${parsed.data.name}" berhasil dibuat.`,
  };
}

export async function updateCategory(
  _previous: CategoryActionState,
  formData: FormData,
): Promise<CategoryActionState> {
  await requireAdmin();

  const id = readId(formData.get("id"));
  if (id === null) {
    return { status: "error", message: "Kategori tidak ditemukan.", code: "NOT_FOUND" };
  }
  const parsed = categoryFormSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    sortOrder: Number(formData.get("sortOrder") ?? 0),
  });

  if (!parsed.success) {
    return { status: "error", message: firstIssue(parsed.error) };
  }

  const [before] = await db
    .select()
    .from(categories)
    .where(eq(categories.id, id))
    .limit(1);

  if (!before) {
    return { status: "error", message: "Kategori tidak ditemukan.", code: "NOT_FOUND" };
  }

  const slug = slugify(parsed.data.name) || "kategori";

  if (await isSlugTaken(slug, id)) {
    return { status: "error", message: "Slug sudah dipakai.", code: "SLUG_TAKEN" };
  }

  await db
    .update(categories)
    .set({
      name: parsed.data.name,
      slug,
      description: parsed.data.description,
      sortOrder: parsed.data.sortOrder,
    })
    .where(eq(categories.id, id));

  await recordAudit({
    action: "category.update",
    entityType: "category",
    entityId: id,
    before: {
      name: before.name,
      slug: before.slug,
      description: before.description,
      sortOrder: before.sortOrder,
    },
    after: {
      name: parsed.data.name,
      slug,
      description: parsed.data.description,
      sortOrder: parsed.data.sortOrder,
    },
  });

  revalidateCategorySurfaces();

  return {
    status: "success",
    message: `Kategori "${parsed.data.name}" berhasil disimpan.`,
  };
}

export async function deleteCategory(
  _previous: CategoryActionState,
  formData: FormData,
): Promise<CategoryActionState> {
  await requireAdmin();

  const id = readId(formData.get("id"));
  if (id === null) {
    return { status: "error", message: "Kategori tidak ditemukan.", code: "NOT_FOUND" };
  }

  const [before] = await db
    .select()
    .from(categories)
    .where(eq(categories.id, id))
    .limit(1);

  if (!before) {
    return { status: "error", message: "Kategori tidak ditemukan.", code: "NOT_FOUND" };
  }

  // Trashed products keep their categoryId, so they are counted here too:
  // nulling it would silently strip the category from a later restore.
  const [used] = await db
    .select({ total: count() })
    .from(products)
    .where(eq(products.categoryId, id));

  const productCount = Number(used?.total ?? 0);

  if (productCount > 0) {
    return {
      status: "error",
      message: `Kategori masih dipakai oleh ${productCount} produk.`,
      code: "CATEGORY_IN_USE",
      productCount,
    };
  }

  const [total] = await db.select({ total: count() }).from(categories);

  if (Number(total?.total ?? 0) <= 1) {
    return {
      status: "error",
      message: "Kategori terakhir tidak boleh dihapus.",
      code: "LAST_CATEGORY",
    };
  }

  await db.delete(categories).where(eq(categories.id, id));

  await recordAudit({
    action: "category.delete",
    entityType: "category",
    entityId: id,
    before: {
      name: before.name,
      slug: before.slug,
      description: before.description,
      sortOrder: before.sortOrder,
    },
  });

  revalidateCategorySurfaces();

  return { status: "success", message: `Kategori "${before.name}" berhasil dihapus.` };
}
