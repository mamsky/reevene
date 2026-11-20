import { z } from "zod";
import { checkboxField, idSchema, sortOrderSchema } from "./shared";

export const orderStepSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Judul langkah wajib diisi")
    .max(120, "Judul langkah maksimal 120 karakter"),
  description: z
    .string()
    .trim()
    .min(1, "Deskripsi langkah wajib diisi")
    .max(1000, "Deskripsi langkah maksimal 1000 karakter"),
  sortOrder: sortOrderSchema.default(0),
  isActive: checkboxField.default(true),
});

export type OrderStepInput = z.infer<typeof orderStepSchema>;

export const orderStepUpdateSchema = orderStepSchema.partial().extend({ id: idSchema });
export type OrderStepUpdateInput = z.infer<typeof orderStepUpdateSchema>;
