import { z } from "zod";

const MIN_PASSWORD_LENGTH = 12;

export const emailField = z.email("Email tidak valid").max(254, "Email maksimal 254 karakter");

export const passwordField = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Kata sandi minimal ${MIN_PASSWORD_LENGTH} karakter`)
  .max(128, "Kata sandi maksimal 128 karakter");

export const signInSchema = z.object({
  email: emailField,
  password: z.string().min(1, "Kata sandi wajib diisi"),
});

export type SignInInput = z.infer<typeof signInSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi"),
    newPassword: passwordField,
    confirmPassword: z.string().min(1, "Konfirmasi kata sandi wajib diisi"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Konfirmasi kata sandi tidak cocok",
    path: ["confirmPassword"],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "Kata sandi baru harus berbeda dari kata sandi saat ini",
    path: ["newPassword"],
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const currentPasswordSchema = z.object({
  currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi"),
});

export type CurrentPasswordInput = z.infer<typeof currentPasswordSchema>;

export const totpSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Kode harus 6 digit angka"),
});

export type TotpInput = z.infer<typeof totpSchema>;

export const backupCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Kode cadangan wajib diisi")
    .max(64, "Kode cadangan tidak valid"),
});

export type BackupCodeInput = z.infer<typeof backupCodeSchema>;
