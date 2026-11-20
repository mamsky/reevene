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

export const productCreateSchema = productSchema;
export const productUpdateSchema = productSchema.partial().extend({ id: idSchema });

export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
