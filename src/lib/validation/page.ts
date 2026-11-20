import { z } from "zod";
import { idSchema, slugSchema } from "./shared";

export const pageSchema = z.object({
  slug: slugSchema,
  title: z
    .string()
    .trim()
    .min(1, "Judul halaman wajib diisi")
    .max(120, "Judul halaman maksimal 120 karakter"),
  bodyMarkdown: z
    .string()
    .trim()
    .max(50000, "Isi halaman maksimal 50000 karakter")
    .default(""),
});

export type PageInput = z.infer<typeof pageSchema>;

export const pageUpdateSchema = pageSchema.partial().extend({ id: idSchema });
export type PageUpdateInput = z.infer<typeof pageUpdateSchema>;
