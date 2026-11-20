"use server";

import { APIError } from "better-auth/api";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { recordAudit } from "@/lib/audit";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/session";
import {
  changePasswordSchema,
  currentPasswordSchema,
} from "@/lib/validation/auth";

export type AccountActionState = {
  error?: string;
  success?: string;
};

const WRONG_PASSWORD = "Kata sandi saat ini salah.";
const RATE_LIMITED = "Terlalu banyak percobaan. Coba lagi nanti.";

/**
 * Security-critical, not redundant: `session.cookieCache` keeps a signed
 * `session_data` snapshot valid for 5 minutes after its rows are deleted, so a
 * revoked session would still pass `requireAdmin()` until that cookie expires.
 */
async function clearSessionCookies(): Promise<void> {
  const context = await auth.$context;
  const cookieStore = await cookies();
  cookieStore.delete(context.createAuthCookie("session_token").name);
  cookieStore.delete(context.createAuthCookie("session_data").name);
}

/**
 * Collapses every better-auth failure onto a small fixed set of Indonesian
 * messages. Passing `error.message` through would surface internal codes and,
 * for the password endpoints, distinguish "wrong password" from "no credential
 * account", which is an account-state oracle.
 */
function messageFor(error: unknown, fallback: string): string {
  if (error instanceof APIError) {
    if (error.status === "TOO_MANY_REQUESTS" || error.statusCode === 429) {
      return RATE_LIMITED;
    }
    const code = error.body?.code;
    if (code === "INVALID_PASSWORD" || code === "CREDENTIAL_ACCOUNT_NOT_FOUND") {
      return WRONG_PASSWORD;
    }
  }
  return fallback;
}

export async function changePassword(
  _previous: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const session = await requireAdmin();

  const parsed = changePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  try {
    await auth.api.changePassword({
      body: {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
        revokeOtherSessions: true,
      },
      headers: await headers(),
    });
  } catch (error: unknown) {
    return { error: messageFor(error, "Gagal mengubah kata sandi.") };
  }

  await recordAudit({
    action: "account.password.change",
    entityType: "user",
    entityId: session.user.id,
  });

  return {
    success: "Kata sandi berhasil diubah. Sesi lain sudah dikeluarkan.",
  };
}

export async function revokeAllSessions(): Promise<AccountActionState> {
  const session = await requireAdmin();

  try {
    await auth.api.revokeUserSessions({
      body: { userId: session.user.id },
      headers: await headers(),
    });
  } catch (error: unknown) {
    return { error: messageFor(error, "Gagal mengeluarkan sesi.") };
  }

  await recordAudit({
    action: "account.sessions.revoke",
    entityType: "user",
    entityId: session.user.id,
  });

  await clearSessionCookies();
  redirect("/admin/login");
}

export async function resetTwoFactor(
  _previous: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const session = await requireAdmin();

  const parsed = currentPasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  try {
    await auth.api.disableTwoFactor({
      body: { password: parsed.data.currentPassword },
      headers: await headers(),
    });
  } catch (error: unknown) {
    return {
      error: messageFor(error, "Gagal mereset autentikasi dua faktor."),
    };
  }

  await recordAudit({
    action: "account.twofactor.reset",
    entityType: "user",
    entityId: session.user.id,
  });

  try {
    await auth.api.revokeUserSessions({
      body: { userId: session.user.id },
      headers: await headers(),
    });
  } catch {
    // Removing the authenticator is the security-critical half of this action
    // and has already committed. If the session sweep fails, the admin is still
    // forced to re-enrol on the next sign-in because twoFactorEnabled is now
    // false, so failing the whole action would only leave them signed in with a
    // stale challenge cookie.
  }

  await clearSessionCookies();
  redirect("/admin/login");
}
