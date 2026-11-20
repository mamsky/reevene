import { z } from "zod";

export const slugSchema = z
  .string()
  .trim()
  .min(1, "Slug wajib diisi")
  .max(80, "Slug maksimal 80 karakter")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung");

export const idSchema = z.uuid("ID tidak valid");

export const sortOrderSchema = z
  .number()
  .int("Urutan harus bilangan bulat")
  .min(0, "Urutan minimal 0")
  .max(9999, "Urutan maksimal 9999");

export const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter`)
    .transform((value) => (value === "" ? null : value))
    .nullable();

export const checkboxField = z
  .union([z.boolean(), z.literal("on"), z.literal("true"), z.literal("false"), z.literal("")])
  .transform((value) => value === true || value === "on" || value === "true");
