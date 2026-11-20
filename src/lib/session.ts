import "server-only";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";

/**
 * Set by the two-factor plugin while a TOTP challenge is outstanding. During
 * that window the plugin calls `setNewSession(null)`, so there is no session to
 * read and the visitor must be sent to the challenge page rather than to login.
 */
const TWO_FACTOR_COOKIE = "two_factor";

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

/**
 * The authorization boundary for every admin layout and Server Action.
 *
 * Redirects (never returns) in four cases:
 *   - no session                  -> /admin/login
 *   - role is not "admin"         -> /admin/forbidden (403 page)
 *   - 2FA enrolled but challenge  -> /admin/2fa
 *     not completed
 *   - 2FA not enrolled yet        -> /admin/2fa/setup
 *
 * The last check is skipped when `allowUnenrolled` is true, which is what the
 * `(admin-auth)` layout passes so the setup page itself can render. Without
 * that exemption the guarded layout would bounce an unenrolled admin to a page
 * that the same layout refuses to serve, producing an infinite redirect.
 *
 * `redirect()` throws, so callers cannot forget to return.
 */
export async function requireAdmin(
  opts: { allowUnenrolled?: boolean } = {},
): Promise<AdminSession> {
  const session = await getSession();

  if (!session) {
    const cookieStore = await cookies();
    if (cookieStore.has(TWO_FACTOR_COOKIE)) {
      redirect("/admin/2fa");
    }
    redirect("/admin/login");
  }

  if (session.user.role !== "admin") {
    redirect("/admin/forbidden");
  }

  if (!opts.allowUnenrolled && session.user.twoFactorEnabled === false) {
    redirect("/admin/2fa/setup");
  }

  return session;
}
