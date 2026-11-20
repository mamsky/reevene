import { z } from "zod";
import { idSchema, slugSchema, sortOrderSchema } from "./shared";

export const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama kategori wajib diisi")
    .max(80, "Nama kategori maksimal 80 karakter"),
  slug: slugSchema,
  description: z
    .string()
    .trim()
    .max(500, "Deskripsi maksimal 500 karakter")
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .default(null),
  sortOrder: sortOrderSchema.default(0),
});

export type CategoryInput = z.infer<typeof categorySchema>;

export const categoryUpdateSchema = categorySchema.partial().extend({ id: idSchema });
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>;
