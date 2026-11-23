import { z } from "zod";

export const slugSchema = z
  .string()
  .trim()
  .min(1, "Slug wajib diisi")
  .max(80, "Slug maksimal 80 karakter")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung");

export const idSchema = z.uuid("ID tidak valid");

/**
 * Reads a UUID out of a `FormData` entry, returning `null` when it is missing
 * or malformed. Every mutating action routes its row id through this instead of
 * casting, so a hand-crafted POST cannot push an arbitrary string into a
 * `where id = ?` clause.
 */
export function readId(value: FormDataEntryValue | null): string | null {
  const parsed = idSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * Parses a comma-separated id list from one `FormData` entry. Used by the
 * reorder actions, which post the whole visible order at once. One malformed
 * element fails the whole list, so a tampered payload is rejected before it can
 * rewrite `sortOrder`.
 */
export const idListSchema = z
  .string()
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  )
  .pipe(z.array(idSchema).min(1, "Daftar urutan kosong"));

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
