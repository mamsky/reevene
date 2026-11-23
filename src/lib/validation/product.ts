import { z } from "zod";
import { checkboxField, idSchema, slugSchema, sortOrderSchema } from "./shared";

export const productSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama produk wajib diisi")
    .max(120, "Nama produk maksimal 120 karakter"),
  slug: slugSchema,
  description: z
    .string()
    .trim()
    .max(10000, "Deskripsi maksimal 10000 karakter")
    .default(""),
  price: z
    .number()
    .int("Harga harus bilangan bulat rupiah")
    .min(0, "Harga tidak boleh negatif")
    .max(1_000_000_000, "Harga maksimal Rp 1.000.000.000"),
  stock: z
    .number()
    .int("Stok harus bilangan bulat")
    .min(0, "Stok tidak boleh negatif")
    .max(1_000_000, "Stok maksimal 1.000.000"),
  categoryId: idSchema.nullable().default(null),
  isFeatured: checkboxField.default(false),
  isActive: checkboxField.default(true),
  sortOrder: sortOrderSchema.default(0),
});

export type ProductInput = z.infer<typeof productSchema>;

export const productVariantSchema = z.object({
  size: z
    .string()
    .trim()
    .min(1, "Ukuran wajib diisi")
    .max(40, "Ukuran maksimal 40 karakter"),
  stock: z
    .number()
    .int("Stok ukuran harus bilangan bulat")
    .min(0, "Stok ukuran tidak boleh negatif")
    .max(1_000_000, "Stok ukuran maksimal 1.000.000"),
});

export type ProductVariantInput = z.infer<typeof productVariantSchema>;

export const MAX_PRODUCT_VARIANTS = 50;

/**
 * Rejects duplicate size names case-insensitively, because "M" and "m" would
 * otherwise both insert and collide on the table's unique index, surfacing as an
 * opaque database error instead of a form message.
 */
export const productVariantListSchema = z
  .array(productVariantSchema)
  .max(MAX_PRODUCT_VARIANTS, `Maksimal ${MAX_PRODUCT_VARIANTS} ukuran per produk`)
  .refine(
    (list) => new Set(list.map((item) => item.size.toLowerCase())).size === list.length,
    "Nama ukuran tidak boleh sama",
  );

export const productCreateSchema = productSchema;
export const productUpdateSchema = productSchema.partial().extend({ id: idSchema });

export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
