import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";

/**
 * The current request's session, or `null` when the visitor is not signed in.
 *
 * Never cache the result across requests: the value is derived from the
 * incoming `headers()` and must be re-read on every call.
 */
export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

export type AdminSession = NonNullable<Awaited<ReturnType<typeof getSession>>>;

/** Roles that may reach the admin dashboard at all. */
export const ADMIN_ROLES = ["admin", "super_admin"] as const;

export type AdminRole = (typeof ADMIN_ROLES)[number];

/**
 * The authorization boundary for every admin layout and Server Action.
 *
 * Redirects (never returns) in three cases:
 *   - no session                -> /admin/login
 *   - user is banned            -> /admin/forbidden (403 page)
 *   - role is not an admin role -> /admin/forbidden (403 page)
 *
 * The banned check cannot be delegated to Better Auth. The admin plugin only
 * consults `user.banned` inside its `session.create.before` hook, so banning an
 * account blocks the *next* sign-in but leaves every already-issued session
 * valid until it expires. Checking here closes that window on the very next
 * request.
 *
 * `redirect()` throws, so callers cannot forget to return.
 */
export async function requireAdmin(): Promise<AdminSession> {
  const session = await getSession();

  if (!session) {
    redirect("/admin/login");
  }

  if (session.user.banned) {
    redirect("/admin/forbidden");
  }

  if (!ADMIN_ROLES.includes(session.user.role as AdminRole)) {
    redirect("/admin/forbidden");
  }

  return session;
}

/**
 * Same boundary as `requireAdmin`, but restricted to `super_admin`.
 *
 * Used by the account-management surface: a plain `admin` can run the shop, but
 * only a `super_admin` may mint new accounts. Returns the session so the caller
 * can stamp the actor onto an audit entry.
 */
export async function requireSuperAdmin(): Promise<AdminSession> {
  const session = await requireAdmin();

  if (session.user.role !== "super_admin") {
    redirect("/admin/forbidden");
  }

  return session;
}
