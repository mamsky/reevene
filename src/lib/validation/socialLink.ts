import { z } from "zod";
import { checkboxField, idSchema, sortOrderSchema } from "./shared";

export const socialLinkSchema = z.object({
  platform: z
    .string()
    .trim()
    .min(1, "Platform wajib diisi")
    .max(50, "Platform maksimal 50 karakter"),
  label: z
    .string()
    .trim()
    .min(1, "Label wajib diisi")
    .max(60, "Label maksimal 60 karakter"),
  url: z
    .url("URL tidak valid")
    .max(500, "URL maksimal 500 karakter")
    .refine((value) => /^https?:\/\//.test(value), "URL harus diawali http:// atau https://"),
  sortOrder: sortOrderSchema.default(0),
  isActive: checkboxField.default(true),
});

export type SocialLinkInput = z.infer<typeof socialLinkSchema>;

export const socialLinkUpdateSchema = socialLinkSchema.partial().extend({ id: idSchema });
export type SocialLinkUpdateInput = z.infer<typeof socialLinkUpdateSchema>;
