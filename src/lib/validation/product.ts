import { z } from "zod";
import { DISCOUNT_TYPES, validateDiscountInput } from "@/lib/discount";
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
  discountType: z.enum(DISCOUNT_TYPES).default("none"),
  discountValue: z
    .number()
    .int("Nilai diskon harus bilangan bulat")
    .min(0, "Nilai diskon tidak boleh negatif")
    .max(1_000_000_000, "Nilai diskon maksimal Rp 1.000.000.000")
    .default(0),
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

/**
 * `productSchema` deliberately stays refinement-free: Zod refuses `.partial()`
 * on object schemas that carry refinements, and `productUpdateSchema` needs it.
 * The cross-field discount rule therefore lives on the create/update schemas.
 */
function checkDiscount(
  value: { price: number; discountType: string; discountValue: number },
  ctx: z.RefinementCtx,
): void {
  const message = validateDiscountInput({
    price: value.price,
    discountType: value.discountType as ProductInput["discountType"],
    discountValue: value.discountValue,
  });
  if (message) {
    ctx.addIssue({ code: "custom", message, path: ["discountValue"] });
  }
}

export const productCreateSchema = productSchema.superRefine(checkDiscount);
export const productUpdateSchema = productSchema
  .partial()
  .extend({ id: idSchema })
  .superRefine((value, ctx) => {
    if (value.discountType === undefined && value.discountValue === undefined) return;
    if (value.price === undefined) return;
    checkDiscount(
      {
        price: value.price,
        discountType: value.discountType ?? "none",
        discountValue: value.discountValue ?? 0,
      },
      ctx,
    );
  });

export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
