"use server";

import { APIError } from "better-auth/api";
import { and, eq, ne } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";

import { recordAudit } from "@/lib/audit";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { requireSuperAdmin } from "@/lib/session";
import { DEFAULT_RESET_PASSWORD, createUserSchema, updateUserSchema } from "@/lib/validation/user";

import type { CreateUserActionState, UserRowActionState } from "./user-state";

function firstIssue(error: { issues: { message: string }[] }): string {
  return error.issues[0]?.message ?? "Data akun tidak valid.";
}

/**
 * Collapses better-auth failures onto fixed Indonesian messages so an internal
 * error code never reaches the browser.
 */
function messageFor(error: unknown): { message: string; code: "EMAIL_TAKEN" | "FAILED" } {
  if (error instanceof APIError) {
    const code = error.body?.code;
    if (
      code === "USER_ALREADY_EXISTS" ||
      code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
    ) {
      return { message: "Email sudah dipakai akun lain.", code: "EMAIL_TAKEN" };
    }
    if (error.status === "TOO_MANY_REQUESTS" || error.statusCode === 429) {
      return {
        message: "Terlalu banyak percobaan. Coba lagi nanti.",
        code: "FAILED",
      };
    }
  }
  return { message: "Gagal membuat akun. Coba lagi.", code: "FAILED" };
}

/**
 * Creates an admin account. Restricted to `super_admin`: minting accounts is
 * the one operation that can grant dashboard access, so it must not be
 * available to every admin.
 *
 * Goes through `auth.api.createUser` rather than inserting into `user`
 * directly, because password hashing, the credential `account` row and the
 * `emailVerified` flag are all owned by better-auth.
 */
export async function createUserAccount(
  _previous: CreateUserActionState,
  formData: FormData,
): Promise<CreateUserActionState> {
  await requireSuperAdmin();

  const parsed = createUserSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { status: "error", message: firstIssue(parsed.error), code: "INVALID" };
  }

  const email = parsed.data.email.trim().toLowerCase();

  const [existing] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email))
    .limit(1);

  if (existing) {
    return {
      status: "error",
      message: "Email sudah dipakai akun lain.",
      code: "EMAIL_TAKEN",
    };
  }

  let createdId: string;

  try {
    const created = await auth.api.createUser({
      body: {
        email,
        password: parsed.data.password,
        name: parsed.data.name,
        role: "admin",
      },
      headers: await headers(),
    });
    createdId = created.user.id;
  } catch (error: unknown) {
    const failure = messageFor(error);
    return { status: "error", message: failure.message, code: failure.code };
  }

  await recordAudit({
    action: "user.create",
    entityType: "user",
    entityId: createdId,
    after: { email, name: parsed.data.name, role: "admin" },
  });

  revalidatePath("/admin/pengguna");

  return {
    status: "success",
    message: `Akun "${parsed.data.name}" berhasil dibuat.`,
    email,
  };
}

/**
 * Renames an account or changes its email. Restricted to `super_admin` like
 * account creation: the account list is the only place dashboard access is
 * granted, so a plain admin must not be able to rewrite it.
 *
 * Role is deliberately not editable: the UI only creates `admin` accounts, and
 * a super_admin can only come from the seed script.
 */
export async function updateUserAccount(
  _previous: UserRowActionState,
  formData: FormData,
): Promise<UserRowActionState> {
  await requireSuperAdmin();

  const parsed = updateUserSchema.safeParse({
    userId: formData.get("userId"),
    name: formData.get("name"),
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return { status: "error", message: firstIssue(parsed.error) };
  }

  const { userId } = parsed.data;
  const email = parsed.data.email.trim().toLowerCase();

  const [target] = await db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);

  if (!target) {
    return { status: "error", message: "Akun tidak ditemukan." };
  }

  const [taken] = await db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.email, email), ne(user.id, userId)))
    .limit(1);

  if (taken) {
    return { status: "error", message: "Email sudah dipakai akun lain." };
  }

  try {
    await auth.api.adminUpdateUser({
      body: { userId, data: { name: parsed.data.name, email } },
      headers: await headers(),
    });
  } catch {
    return { status: "error", message: "Gagal menyimpan akun. Coba lagi." };
  }

  await recordAudit({
    action: "user.update",
    entityType: "user",
    entityId: userId,
    before: { name: target.name, email: target.email },
    after: { name: parsed.data.name, email },
  });

  revalidatePath("/admin/pengguna");

  return { status: "success", message: "Akun diperbarui." };
}

/**
 * Resets an account to `DEFAULT_RESET_PASSWORD` and revokes its sessions, so a
 * lost password cannot leave the old owner signed in. The new password is
 * returned once in the message; it is never written to the audit log.
 */
export async function resetUserPassword(
  _previous: UserRowActionState,
  formData: FormData,
): Promise<UserRowActionState> {
  await requireSuperAdmin();

  const userId = String(formData.get("userId") ?? "").trim();
  if (userId === "") {
    return { status: "error", message: "Akun tidak ditemukan." };
  }

  const [target] = await db
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);

  if (!target) {
    return { status: "error", message: "Akun tidak ditemukan." };
  }

  try {
    const requestHeaders = await headers();
    await auth.api.setUserPassword({
      body: { userId, newPassword: DEFAULT_RESET_PASSWORD },
      headers: requestHeaders,
    });
    await auth.api.revokeUserSessions({ body: { userId }, headers: requestHeaders });
  } catch {
    return { status: "error", message: "Gagal mereset kata sandi. Coba lagi." };
  }

  await recordAudit({
    action: "user.password.reset",
    entityType: "user",
    entityId: userId,
    after: { email: target.email },
  });

  revalidatePath("/admin/pengguna");

  return {
    status: "success",
    message: `Kata sandi direset ke: ${DEFAULT_RESET_PASSWORD}`,
  };
}
