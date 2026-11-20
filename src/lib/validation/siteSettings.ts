import { z } from "zod";

export const WA_NUMBER_PATTERN = /^[1-9]\d{7,14}$/;

export const siteSettingsSchema = z.object({
  brandName: z
    .string()
    .trim()
    .min(1, "Nama brand wajib diisi")
    .max(80, "Nama brand maksimal 80 karakter"),
  tagline: z
    .string()
    .trim()
    .max(160, "Tagline maksimal 160 karakter")
    .default(""),
  logoKey: z
    .string()
    .trim()
    .max(255)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .default(null),
  waNumber: z
    .string()
    .trim()
    .regex(WA_NUMBER_PATTERN, "Nomor WhatsApp harus format internasional tanpa + atau spasi, contoh 628123456789"),
  waMessageTemplate: z
    .string()
    .trim()
    .min(1, "Template pesan wajib diisi")
    .max(1000, "Template pesan maksimal 1000 karakter")
    .refine((value) => value.includes("{product}"), "Template pesan harus memuat {product}"),
  addressLine: z
    .string()
    .trim()
    .max(300, "Alamat maksimal 300 karakter")
    .default(""),
  mapsEmbedUrl: z
    .string()
    .trim()
    .max(1000, "URL peta maksimal 1000 karakter")
    .refine(
      (value) => value === "" || /^https:\/\/(www\.)?google\.[a-z.]+\/maps/.test(value),
      "URL peta harus berupa tautan Google Maps",
    )
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .default(null),
  email: z
    .union([z.literal(""), z.email("Email tidak valid")])
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .default(null),
  phoneDisplay: z
    .string()
    .trim()
    .max(40, "Nomor telepon maksimal 40 karakter")
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .default(null),
  seoTitle: z
    .string()
    .trim()
    .max(70, "Judul SEO maksimal 70 karakter")
    .default(""),
  seoDescription: z
    .string()
    .trim()
    .max(160, "Deskripsi SEO maksimal 160 karakter")
    .default(""),
});

export type SiteSettingsInput = z.infer<typeof siteSettingsSchema>;
