import { z } from "zod";
import { checkboxField, idSchema, sortOrderSchema } from "./shared";

const optionalHref = z
  .string()
  .trim()
  .max(500, "Tautan maksimal 500 karakter")
  .refine(
    (value) => value === "" || value.startsWith("/") || /^https?:\/\//.test(value),
    "Tautan harus diawali / atau http(s)://",
  )
  .transform((value) => (value === "" ? null : value))
  .nullable()
  .default(null);

export const bannerSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Judul banner wajib diisi")
    .max(120, "Judul banner maksimal 120 karakter"),
  subtitle: z
    .string()
    .trim()
    .max(200, "Subjudul maksimal 200 karakter")
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .default(null),
  imageKey: z
    .string()
    .trim()
    .max(255)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .default(null),
  ctaLabel: z
    .string()
    .trim()
    .max(40, "Label tombol maksimal 40 karakter")
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .default(null),
  ctaHref: optionalHref,
  isActive: checkboxField.default(true),
  sortOrder: sortOrderSchema.default(0),
});

export type BannerInput = z.infer<typeof bannerSchema>;

export const bannerUpdateSchema = bannerSchema.partial().extend({ id: idSchema });
export type BannerUpdateInput = z.infer<typeof bannerUpdateSchema>;
