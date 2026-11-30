import { z } from "zod";

import { emailField, passwordField } from "./auth";

/**
 * Password a super admin can hand to an account whose password was lost. It is
 * shown once in the success message; the owner is expected to change it after
 * logging in. Kept at 13 characters so it clears `passwordField`'s 12 minimum.
 */
export const DEFAULT_RESET_PASSWORD = "reevene123456";

const nameField = z
  .string()
  .trim()
  .min(1, "Nama wajib diisi")
  .max(120, "Nama maksimal 120 karakter");

export const createUserSchema = z.object({
  name: nameField,
  email: emailField,
  password: passwordField,
});

export const updateUserSchema = z.object({
  userId: z.string().trim().min(1, "Akun tidak valid"),
  name: nameField,
  email: emailField,
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
