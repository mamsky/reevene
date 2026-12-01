"use server";

import type { Route } from "next";
import { and, asc, count, desc, eq, isNull, like, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { recordAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { categories, productImages, products, productVariants } from "@/lib/db/schema";
import { deleteMedia } from "@/lib/media";
import { requireAdmin } from "@/lib/session";
import { processUpload, UploadError } from "@/lib/upload";
import { productCreateSchema, productVariantListSchema } from "@/lib/validation/product";
import { readId } from "@/lib/validation/shared";

import type {
  GalleryActionState,
  ProductActionState,
  ProductFieldErrors,
  ProductListResult,
  ProductSortKey,
  ProductStatusFilter,
  TrashActionState,
  TrashListResult,
} from "./product-state";
import { MAX_PRODUCT_IMAGES, PRODUCT_PAGE_SIZE } from "./product-state";

type GalleryEntry = { key: string; alt: string };

const EXISTING_PREFIX = "existing:";
const NEW_PREFIX = "new:";

function firstIssue(error: { issues: { path: PropertyKey[]; message: string }[] }): {
  message: string;
  fieldErrors: ProductFieldErrors;
} {
  const fieldErrors: ProductFieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !fieldErrors[key as keyof ProductFieldErrors]) {
      fieldErrors[key as keyof ProductFieldErrors] = issue.message;
    }
  }
  return {
    message: error.issues[0]?.message ?? "Data produk tidak valid.",
    fieldErrors,
  };
}

function parseGallery(raw: unknown): GalleryEntry[] {
  if (typeof raw !== "string" || raw.trim() === "") return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is { key: unknown; alt?: unknown } =>
          typeof item === "object" && item !== null && "key" in item,
      )
      .map((item) => ({
        key: String(item.key),
        alt: typeof item.alt === "string" ? item.alt.trim().slice(0, 255) : "",
      }));
  } catch {
    return [];
  }
}

function collectNewFiles(formData: FormData, gallery: GalleryEntry[]): File[] {
  const files: File[] = [];
  for (const entry of gallery) {
    if (!entry.key.startsWith(NEW_PREFIX)) continue;
    const value = formData.get(entry.key);
    if (value instanceof File && value.size > 0) {
      files.push(value);
    }
  }
  return files;
}

/**
 * Rejects a duplicate slug instead of silently suffixing it: a product URL that
 * quietly becomes `kaos-2` would break every WhatsApp link already shared.
 */
async function isSlugTaken(slug: string, excludeId?: string): Promise<boolean> {
  const rows = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.slug, slug))
    .limit(1);

  const existing = rows[0];
  if (!existing) return false;
  return existing.id !== excludeId;
}

type ParsedVariants = { sizes: { size: string; stock: number }[] };

function parseVariants(raw: FormDataEntryValue | null): ParsedVariants | { error: string } {
  if (typeof raw !== "string" || raw.trim() === "") return { sizes: [] };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { error: "Format ukuran tidak valid." };
  }
  if (!Array.isArray(json)) return { error: "Format ukuran tidak valid." };

  const entries = json
    .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    .map((item) => ({ size: String(item.size ?? ""), stock: Number(item.stock ?? 0) }))
    .filter((item) => item.size.trim() !== "" || item.stock !== 0);

  const parsed = productVariantListSchema.safeParse(entries);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data ukuran tidak valid." };
  }
  return { sizes: parsed.data };
}

function totalStock(sizes: { stock: number }[]): number {
  return sizes.reduce((sum, item) => sum + item.stock, 0);
}

/** A `none` type resolves to value 0 so switching type back clears the stale number. */
function parseDiscount(formData: FormData): { discountType: string; discountValue: number } {
  const rawType = String(formData.get("discountType") ?? "none").trim();
  const rawValue = String(formData.get("discountValue") ?? "").trim();
  if (rawType === "none" || rawValue === "") {
    return { discountType: rawType === "" ? "none" : rawType, discountValue: 0 };
  }
  return { discountType: rawType, discountValue: Number(rawValue) };
}

function revalidateProductSurfaces(slug?: string): void {
  revalidatePath("/admin/produk");
  revalidatePath("/admin/sampah");
  revalidatePath("/produk");
  revalidatePath("/");
  if (slug) {
    revalidatePath(`/produk/${slug}`);
  }
}

function uploadErrorMessage(error: unknown): string {
  if (error instanceof UploadError) return error.message;
  if (error instanceof Error) return error.message;
  return "Gagal mengunggah gambar.";
}

export async function createProduct(
  _previous: ProductActionState,
  formData: FormData,
): Promise<ProductActionState> {
  await requireAdmin();

  const gallery = parseGallery(formData.get("gallery"));
  if (gallery.length > MAX_PRODUCT_IMAGES) {
    return {
      status: "error",
      message: `Maksimal ${MAX_PRODUCT_IMAGES} gambar per produk.`,
      code: "TOO_MANY_IMAGES",
    };
  }

  const rawPrice = String(formData.get("price") ?? "").trim();
  const rawStock = String(formData.get("stock") ?? "").trim();
  const rawCategory = String(formData.get("categoryId") ?? "").trim();
  const discount = parseDiscount(formData);

  // Sizes own the stock when any are given: the base stock input is not even
  // rendered then, so requiring it would reject every sized product.
  const variants = parseVariants(formData.get("variants"));
  if ("error" in variants) {
    return { status: "error", message: variants.error, fieldErrors: { stock: variants.error }, code: "INVALID_INPUT" };
  }

  const preErrors: ProductFieldErrors = {};
  if (rawPrice === "") preErrors.price = "Harga wajib diisi";
  if (variants.sizes.length === 0 && rawStock === "") preErrors.stock = "Stok wajib diisi";
  if (Object.keys(preErrors).length > 0) {
    return { status: "error", message: "Periksa kembali data produk.", fieldErrors: preErrors };
  }

  const parsed = productCreateSchema.safeParse({
    name: formData.get("name"),
    slug: formData.get("slug"),
    description: formData.get("description") ?? "",
    price: Number(rawPrice),
    discountType: discount.discountType,
    discountValue: discount.discountValue,
    stock: variants.sizes.length > 0 ? totalStock(variants.sizes) : Number(rawStock),
    categoryId: rawCategory === "" ? null : rawCategory,
    isFeatured: formData.get("isFeatured") ?? false,
    isActive: formData.get("isActive") ?? false,
    sortOrder: Number(formData.get("sortOrder") ?? 0),
  });

  if (!parsed.success) {
    const { message, fieldErrors } = firstIssue(parsed.error);
    return { status: "error", message, fieldErrors, code: "INVALID_INPUT" };
  }

  if (await isSlugTaken(parsed.data.slug)) {
    return {
      status: "error",
      message: "Slug sudah dipakai.",
      fieldErrors: { slug: "Slug sudah dipakai." },
      code: "SLUG_TAKEN",
    };
  }

  const productId = crypto.randomUUID();
  const files = collectNewFiles(formData, gallery);
  const writtenKeys: string[] = [];

  try {
    await db.transaction(async (tx) => {
      await tx.insert(products).values({
        id: productId,
        name: parsed.data.name,
        slug: parsed.data.slug,
        description: parsed.data.description,
        price: parsed.data.price,
        discountType: parsed.data.discountType,
        discountValue: parsed.data.discountValue,
        stock: parsed.data.stock,
        categoryId: parsed.data.categoryId,
        isFeatured: parsed.data.isFeatured,
        isActive: parsed.data.isActive,
        sortOrder: parsed.data.sortOrder,
      });

      if (variants.sizes.length > 0) {
        await tx.insert(productVariants).values(
          variants.sizes.map((item, index) => ({
            productId,
            size: item.size,
            stock: item.stock,
            sortOrder: index,
          })),
        );
      }

      let index = 0;
      for (const file of files) {
        const processed = await processUpload(file);
        writtenKeys.push(processed.keyLarge, processed.keySmall);
        await tx.insert(productImages).values({
          productId,
          storageKey: processed.keyLarge,
          width: processed.width,
          height: processed.height,
          alt: gallery.filter((entry) => entry.key.startsWith(NEW_PREFIX))[index]?.alt ?? "",
          sortOrder: index,
          isPrimary: index === 0,
        });
        index += 1;
      }
    });
  } catch (error: unknown) {
    await Promise.all(writtenKeys.map((key) => deleteMedia(key)));
    return {
      status: "error",
      message: `Gagal menyimpan produk: ${uploadErrorMessage(error)}`,
      code: "UPLOAD_FAILED",
    };
  }

  await recordAudit({
    action: "product.create",
    entityType: "product",
    entityId: productId,
    after: {
      name: parsed.data.name,
      slug: parsed.data.slug,
      price: parsed.data.price,
      discountType: parsed.data.discountType,
      discountValue: parsed.data.discountValue,
      stock: parsed.data.stock,
      categoryId: parsed.data.categoryId,
      isFeatured: parsed.data.isFeatured,
      isActive: parsed.data.isActive,
      sortOrder: parsed.data.sortOrder,
      imageCount: files.length,
      sizes: variants.sizes,
    },
  });

  revalidateProductSurfaces(parsed.data.slug);

  return {
    status: "success",
    message: `Produk "${parsed.data.name}" berhasil dibuat.`,
    productId,
  };
}

export async function updateProduct(
  _previous: ProductActionState,
  formData: FormData,
): Promise<ProductActionState> {
  await requireAdmin();

  const id = readId(formData.get("id"));
  if (id === null) {
    return { status: "error", message: "Produk tidak ditemukan.", code: "NOT_FOUND" };
  }

  const gallery = parseGallery(formData.get("gallery"));
  if (gallery.length > MAX_PRODUCT_IMAGES) {
    return {
      status: "error",
      message: `Maksimal ${MAX_PRODUCT_IMAGES} gambar per produk.`,
      code: "TOO_MANY_IMAGES",
    };
  }

  const rawPrice = String(formData.get("price") ?? "").trim();
  const rawStock = String(formData.get("stock") ?? "").trim();
  const rawCategory = String(formData.get("categoryId") ?? "").trim();
  const discount = parseDiscount(formData);

  // Sizes own the stock when any are given: the base stock input is not even
  // rendered then, so requiring it would reject every sized product.
  const variants = parseVariants(formData.get("variants"));
  if ("error" in variants) {
    return {
      status: "error",
      message: variants.error,
      fieldErrors: { stock: variants.error },
      code: "INVALID_INPUT",
    };
  }

  const preErrors: ProductFieldErrors = {};
  if (rawPrice === "") preErrors.price = "Harga wajib diisi";
  if (variants.sizes.length === 0 && rawStock === "") preErrors.stock = "Stok wajib diisi";
  if (Object.keys(preErrors).length > 0) {
    return { status: "error", message: "Periksa kembali data produk.", fieldErrors: preErrors };
  }

  const parsed = productCreateSchema.safeParse({
    name: formData.get("name"),
    slug: formData.get("slug"),
    description: formData.get("description") ?? "",
    price: Number(rawPrice),
    discountType: discount.discountType,
    discountValue: discount.discountValue,
    stock: variants.sizes.length > 0 ? totalStock(variants.sizes) : Number(rawStock),
    categoryId: rawCategory === "" ? null : rawCategory,
    isFeatured: formData.get("isFeatured") ?? false,
    isActive: formData.get("isActive") ?? false,
    sortOrder: Number(formData.get("sortOrder") ?? 0),
  });

  if (!parsed.success) {
    const { message, fieldErrors } = firstIssue(parsed.error);
    return { status: "error", message, fieldErrors, code: "INVALID_INPUT" };
  }

  const [before] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  if (!before) {
    return { status: "error", message: "Produk tidak ditemukan.", code: "NOT_FOUND" };
  }

  if (await isSlugTaken(parsed.data.slug, id)) {
    return {
      status: "error",
      message: "Slug sudah dipakai.",
      fieldErrors: { slug: "Slug sudah dipakai." },
      code: "SLUG_TAKEN",
    };
  }

  const existingRows = await db
    .select()
    .from(productImages)
    .where(eq(productImages.productId, id))
    .orderBy(asc(productImages.sortOrder));

  const beforeSizes = await db
    .select({ size: productVariants.size, stock: productVariants.stock })
    .from(productVariants)
    .where(eq(productVariants.productId, id))
    .orderBy(asc(productVariants.sortOrder));

  const keptIds = new Set(
    gallery
      .filter((entry) => entry.key.startsWith(EXISTING_PREFIX))
      .map((entry) => entry.key.slice(EXISTING_PREFIX.length)),
  );
  const removedRows = existingRows.filter((row) => !keptIds.has(row.id));
  const files = collectNewFiles(formData, gallery);
  const newEntries = gallery.filter((entry) => entry.key.startsWith(NEW_PREFIX));
  const writtenKeys: string[] = [];

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(products)
        .set({
          name: parsed.data.name,
          slug: parsed.data.slug,
          description: parsed.data.description,
          price: parsed.data.price,
          discountType: parsed.data.discountType,
          discountValue: parsed.data.discountValue,
          stock: parsed.data.stock,
          categoryId: parsed.data.categoryId,
          isFeatured: parsed.data.isFeatured,
          isActive: parsed.data.isActive,
          sortOrder: parsed.data.sortOrder,
          updatedAt: new Date(),
        })
        .where(eq(products.id, id));

      await tx.delete(productVariants).where(eq(productVariants.productId, id));
      if (variants.sizes.length > 0) {
        await tx.insert(productVariants).values(
          variants.sizes.map((item, index) => ({
            productId: id,
            size: item.size,
            stock: item.stock,
            sortOrder: index,
          })),
        );
      }

      if (removedRows.length > 0) {
        await tx.delete(productImages).where(
          sql`${productImages.id} IN ${sql.raw(
            `(${removedRows.map((row) => `'${row.id.replace(/'/g, "''")}'`).join(",")})`,
          )}`,
        );
      }

      let sortOrder = 0;
      for (const entry of gallery) {
        if (!entry.key.startsWith(EXISTING_PREFIX)) continue;
        const imageId = entry.key.slice(EXISTING_PREFIX.length);
        await tx
          .update(productImages)
          .set({ alt: entry.alt, sortOrder, isPrimary: sortOrder === 0 })
          .where(and(eq(productImages.id, imageId), eq(productImages.productId, id)));
        sortOrder += 1;
      }

      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];
        if (!file) continue;
        const processed = await processUpload(file);
        writtenKeys.push(processed.keyLarge, processed.keySmall);
        await tx.insert(productImages).values({
          productId: id,
          storageKey: processed.keyLarge,
          width: processed.width,
          height: processed.height,
          alt: newEntries[index]?.alt ?? "",
          sortOrder,
          isPrimary: sortOrder === 0,
        });
        sortOrder += 1;
      }
    });
  } catch (error: unknown) {
    await Promise.all(writtenKeys.map((key) => deleteMedia(key)));
    return {
      status: "error",
      message: `Gagal menyimpan produk: ${uploadErrorMessage(error)}`,
      code: "UPLOAD_FAILED",
    };
  }

  // Files for removed rows are deleted only once the transaction has committed,
  // so a rollback never leaves a database row pointing at a missing file.
  await Promise.all(
    removedRows.flatMap((row) => [
      deleteMedia(row.storageKey),
      deleteMedia(row.storageKey.replace(/\.webp$/, "-sm.webp")),
    ]),
  );

  await recordAudit({
    action: "product.update",
    entityType: "product",
    entityId: id,
    before: {
      name: before.name,
      slug: before.slug,
      price: before.price,
      discountType: before.discountType,
      discountValue: before.discountValue,
      stock: before.stock,
      categoryId: before.categoryId,
      isFeatured: before.isFeatured,
      isActive: before.isActive,
      sortOrder: before.sortOrder,
      imageCount: existingRows.length,
      sizes: beforeSizes,
    },
    after: {
      name: parsed.data.name,
      slug: parsed.data.slug,
      price: parsed.data.price,
      discountType: parsed.data.discountType,
      discountValue: parsed.data.discountValue,
      stock: parsed.data.stock,
      categoryId: parsed.data.categoryId,
      isFeatured: parsed.data.isFeatured,
      isActive: parsed.data.isActive,
      sortOrder: parsed.data.sortOrder,
      imageCount: keptIds.size + files.length,
      sizes: variants.sizes,
    },
  });

  revalidateProductSurfaces(parsed.data.slug);
  if (before.slug !== parsed.data.slug) {
    revalidatePath(`/produk/${before.slug}`);
  }

  return { status: "success", message: `Produk "${parsed.data.name}" berhasil disimpan.` };
}

async function loadProductImage(imageId: string) {
  const [row] = await db
    .select()
    .from(productImages)
    .where(eq(productImages.id, imageId))
    .limit(1);
  return row;
}

export async function setPrimaryImage(
  _previous: GalleryActionState,
  formData: FormData,
): Promise<GalleryActionState> {
  await requireAdmin();

  const imageId = readId(formData.get("imageId"));
  if (imageId === null) {
    return { status: "error", message: "Gambar tidak ditemukan." };
  }
  const row = await loadProductImage(imageId);
  if (!row) {
    return { status: "error", message: "Gambar tidak ditemukan." };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(productImages)
      .set({ isPrimary: false })
      .where(eq(productImages.productId, row.productId));
    await tx
      .update(productImages)
      .set({ isPrimary: true })
      .where(eq(productImages.id, imageId));
  });

  await recordAudit({
    action: "product.image.primary",
    entityType: "product",
    entityId: row.productId,
    after: { imageId },
  });

  revalidatePath("/admin/produk");
  revalidatePath(`/admin/produk/${row.productId}`);

  return { status: "success", message: "Gambar utama diperbarui." };
}

export async function deleteProductImage(
  _previous: GalleryActionState,
  formData: FormData,
): Promise<GalleryActionState> {
  await requireAdmin();

  const imageId = readId(formData.get("imageId"));
  if (imageId === null) {
    return { status: "error", message: "Gambar tidak ditemukan." };
  }
  const row = await loadProductImage(imageId);
  if (!row) {
    return { status: "error", message: "Gambar tidak ditemukan." };
  }

  await db.delete(productImages).where(eq(productImages.id, imageId));

  if (row.isPrimary) {
    const [next] = await db
      .select({ id: productImages.id })
      .from(productImages)
      .where(eq(productImages.productId, row.productId))
      .orderBy(asc(productImages.sortOrder))
      .limit(1);
    if (next) {
      await db
        .update(productImages)
        .set({ isPrimary: true })
        .where(eq(productImages.id, next.id));
    }
  }

  await Promise.all([
    deleteMedia(row.storageKey),
    deleteMedia(row.storageKey.replace(/\.webp$/, "-sm.webp")),
  ]);

  await recordAudit({
    action: "product.image.delete",
    entityType: "product",
    entityId: row.productId,
    before: { imageId, storageKey: row.storageKey },
  });

  revalidatePath("/admin/produk");
  revalidatePath(`/admin/produk/${row.productId}`);

  return { status: "success", message: "Gambar dihapus." };
}

export async function reorderImages(
  _previous: GalleryActionState,
  formData: FormData,
): Promise<GalleryActionState> {
  await requireAdmin();

  const productId = readId(formData.get("productId"));
  const gallery = parseGallery(formData.get("gallery"));

  if (productId === null) {
    return { status: "error", message: "Produk tidak ditemukan." };
  }

  const ordered = gallery
    .filter((entry) => entry.key.startsWith(EXISTING_PREFIX))
    .map((entry) => entry.key.slice(EXISTING_PREFIX.length));

  await db.transaction(async (tx) => {
    for (let index = 0; index < ordered.length; index += 1) {
      const imageId = ordered[index];
      if (!imageId) continue;
      await tx
        .update(productImages)
        .set({ sortOrder: index })
        .where(and(eq(productImages.id, imageId), eq(productImages.productId, productId)));
    }
  });

  await recordAudit({
    action: "product.image.reorder",
    entityType: "product",
    entityId: productId,
    after: { order: ordered },
  });

  revalidatePath(`/admin/produk/${productId}`);

  return { status: "success", message: "Urutan gambar disimpan." };
}

/**
 * Server-side list query. Pagination uses limit/offset plus a COUNT(*) so the
 * browser never receives the whole catalog.
 */
export async function listProducts(params: {
  search?: string;
  categoryId?: string;
  status?: ProductStatusFilter;
  sort?: ProductSortKey;
  page?: number;
}): Promise<ProductListResult> {
  await requireAdmin();

  const page = Math.max(1, Math.floor(params.page ?? 1));
  const offset = (page - 1) * PRODUCT_PAGE_SIZE;

  const filters = [isNull(products.deletedAt)];
  if (params.search) {
    filters.push(like(products.name, `%${params.search}%`));
  }
  if (params.categoryId) {
    filters.push(eq(products.categoryId, params.categoryId));
  }
  if (params.status === "aktif") {
    filters.push(eq(products.isActive, true));
    filters.push(sql`${products.stock} > 0`);
  }
  if (params.status === "nonaktif") {
    filters.push(eq(products.isActive, false));
  }
  if (params.status === "habis") {
    filters.push(eq(products.stock, 0));
  }

  const where = and(...filters);

  const orderBy = (() => {
    switch (params.sort) {
      case "nama":
        return asc(products.name);
      case "harga":
        return desc(products.price);
      case "stok":
        return asc(products.stock);
      default:
        return desc(products.updatedAt);
    }
  })();

  const [totals] = await db.select({ total: count() }).from(products).where(where);
  const total = Number(totals?.total ?? 0);

  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      slug: products.slug,
      price: products.price,
      discountType: products.discountType,
      discountValue: products.discountValue,
      stock: products.stock,
      isActive: products.isActive,
      isFeatured: products.isFeatured,
      categoryName: categories.name,
      primaryKey: sql<string | null>`(
        select ${productImages.storageKey} from ${productImages}
        where ${productImages.productId} = ${products.id}
        order by ${productImages.isPrimary} desc, ${productImages.sortOrder} asc
        limit 1
      )`,
      updatedAt: products.updatedAt,
    })
    .from(products)
    .leftJoin(categories, eq(categories.id, products.categoryId))
    .where(where)
    .orderBy(orderBy)
    .limit(PRODUCT_PAGE_SIZE)
    .offset(offset);

  return {
    rows,
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / PRODUCT_PAGE_SIZE)),
  };
}

export async function listCategoryOptions(): Promise<{ id: string; name: string }[]> {
  await requireAdmin();
  return db
    .select({ id: categories.id, name: categories.name })
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.name));
}

export async function getProductForEdit(productId: string) {
  await requireAdmin();

  const [product] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, productId), isNull(products.deletedAt)))
    .limit(1);

  if (!product) return null;

  const images = await db
    .select()
    .from(productImages)
    .where(eq(productImages.productId, productId))
    .orderBy(asc(productImages.sortOrder));

  const sizes = await db
    .select({ size: productVariants.size, stock: productVariants.stock })
    .from(productVariants)
    .where(eq(productVariants.productId, productId))
    .orderBy(asc(productVariants.sortOrder), asc(productVariants.size));

  return { product: { ...product, sizes }, images };
}

async function loadProductForTrash(productId: string) {
  const [row] = await db
    .select({
      id: products.id,
      name: products.name,
      slug: products.slug,
      price: products.price,
      stock: products.stock,
      deletedAt: products.deletedAt,
    })
    .from(products)
    .where(eq(products.id, productId))
    .limit(1);
  return row;
}

export async function deleteProduct(
  _previous: TrashActionState,
  formData: FormData,
): Promise<TrashActionState> {
  await requireAdmin();

  const productId = readId(formData.get("productId"));
  if (productId === null) {
    return { status: "error", message: "Produk tidak ditemukan.", code: "NOT_FOUND" };
  }
  const row = await loadProductForTrash(productId);
  if (!row || row.deletedAt) {
    return { status: "error", message: "Produk tidak ditemukan.", code: "NOT_FOUND" };
  }

  const deletedAt = new Date();
  await db.update(products).set({ deletedAt }).where(eq(products.id, productId));

  await recordAudit({
    action: "product.delete",
    entityType: "product",
    entityId: productId,
    before: { name: row.name, slug: row.slug, price: row.price, stock: row.stock },
    after: { deletedAt: deletedAt.toISOString() },
  });

  revalidateProductSurfaces(row.slug);

  redirect((`/admin/sampah?dihapus=${encodeURIComponent(row.name)}`) as Route);
}

export async function restoreProduct(
  _previous: TrashActionState,
  formData: FormData,
): Promise<TrashActionState> {
  await requireAdmin();

  const productId = readId(formData.get("productId"));
  if (productId === null) {
    return { status: "error", message: "Produk tidak ditemukan.", code: "NOT_FOUND" };
  }
  const row = await loadProductForTrash(productId);
  if (!row) {
    return { status: "error", message: "Produk tidak ditemukan.", code: "NOT_FOUND" };
  }
  if (!row.deletedAt) {
    return {
      status: "error",
      message: "Produk ini tidak sedang di sampah.",
      code: "NOT_TRASHED",
    };
  }

  await db.update(products).set({ deletedAt: null }).where(eq(products.id, productId));

  await recordAudit({
    action: "product.restore",
    entityType: "product",
    entityId: productId,
    before: { deletedAt: row.deletedAt.toISOString() },
    after: { deletedAt: null },
  });

  revalidateProductSurfaces(row.slug);

  redirect((`/admin/produk?dipulihkan=${encodeURIComponent(row.name)}`) as Route);
}

/**
 * The only place a product row may be hard-deleted. Reachable only from the
 * trash view, and only when the operator retypes the product name exactly.
 * Image files are removed after the row delete commits, so a failed delete can
 * never leave a surviving row pointing at a missing file.
 */
export async function purgeProduct(
  _previous: TrashActionState,
  formData: FormData,
): Promise<TrashActionState> {
  await requireAdmin();

  const productId = readId(formData.get("productId"));
  if (productId === null) {
    return { status: "error", message: "Produk tidak ditemukan.", code: "NOT_FOUND" };
  }
  const typedName = String(formData.get("confirmName") ?? "").trim();
  const row = await loadProductForTrash(productId);

  if (!row) {
    return { status: "error", message: "Produk tidak ditemukan.", code: "NOT_FOUND" };
  }
  if (!row.deletedAt) {
    return {
      status: "error",
      message: "Hanya produk di sampah yang bisa dihapus permanen.",
      code: "NOT_TRASHED",
    };
  }
  if (typedName !== row.name) {
    return {
      status: "error",
      message: "Nama produk tidak cocok. Ketik persis sama untuk menghapus permanen.",
      code: "NAME_MISMATCH",
    };
  }

  const imageRows = await db
    .select({ storageKey: productImages.storageKey })
    .from(productImages)
    .where(eq(productImages.productId, productId));

  await db.transaction(async (tx) => {
    await tx.delete(productImages).where(eq(productImages.productId, productId));
    await tx.delete(products).where(eq(products.id, productId));
  });

  await Promise.all(
    imageRows.flatMap((image) => [
      deleteMedia(image.storageKey),
      deleteMedia(image.storageKey.replace(/\.webp$/, "-sm.webp")),
    ]),
  );

  await recordAudit({
    action: "product.purge",
    entityType: "product",
    entityId: productId,
    before: {
      name: row.name,
      slug: row.slug,
      price: row.price,
      stock: row.stock,
      imageCount: imageRows.length,
    },
  });

  revalidateProductSurfaces(row.slug);

  redirect((`/admin/sampah?dihapus-permanen=${encodeURIComponent(row.name)}`) as Route);
}

export async function listTrashedProducts(): Promise<TrashListResult> {
  await requireAdmin();

  const [totals] = await db
    .select({ total: count() })
    .from(products)
    .where(sql`${products.deletedAt} is not null`);
  const total = Number(totals?.total ?? 0);

  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      slug: products.slug,
      price: products.price,
      stock: products.stock,
      deletedAt: products.deletedAt,
      imageCount: count(productImages.id),
    })
    .from(products)
    .leftJoin(productImages, eq(productImages.productId, products.id))
    .where(sql`${products.deletedAt} is not null`)
    .groupBy(products.id)
    .orderBy(desc(products.deletedAt));

  return {
    rows: rows.map((row) => ({
      ...row,
      deletedAt: row.deletedAt as Date,
      imageCount: Number(row.imageCount),
    })),
    total,
  };
}
