import "server-only";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";

/**
 * Logical name of the cookie the two-factor plugin sets while a TOTP challenge
 * is outstanding. During that window the plugin calls `setNewSession(null)`, so
 * there is no session to read and the visitor must be sent to the challenge
 * page rather than to login.
 *
 * The wire name is not this string: better-auth namespaces every cookie as
 * `<prefix>.<name>` and prepends `__Secure-` when secure cookies are on. It is
 * resolved through the auth context below rather than hardcoded, because a
 * hardcoded guess silently stops matching — which is exactly the bug this
 * replaced: the check never fired, so a mid-challenge admin was bounced to
 * /admin/login and could never reach the challenge page.
 */
const TWO_FACTOR_COOKIE = "two_factor";

let twoFactorCookieName: Promise<string> | undefined;

function getTwoFactorCookieName(): Promise<string> {
  twoFactorCookieName ??= auth.$context.then(
    (context) => context.createAuthCookie(TWO_FACTOR_COOKIE).name,
  );
  return twoFactorCookieName;
}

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
 * Redirects (never returns) in five cases:
 *   - no session                  -> /admin/login
 *   - user is banned              -> /admin/forbidden (403 page)
 *   - role is not "admin"         -> /admin/forbidden (403 page)
 *   - 2FA enrolled but challenge  -> /admin/2fa
 *     not completed
 *   - 2FA not enrolled yet        -> /admin/2fa/setup
 *
 * The banned check cannot be delegated to Better Auth. The admin plugin only
 * consults `user.banned` inside its `session.create.before` hook, so banning an
 * account blocks the *next* sign-in but leaves every already-issued session
 * valid until it expires. Checking here closes that window on the very next
 * request.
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
    if (cookieStore.has(await getTwoFactorCookieName())) {
      redirect("/admin/2fa");
    }
    redirect("/admin/login");
  }

  if (session.user.banned) {
    redirect("/admin/forbidden");
  }

  if (session.user.role !== "admin") {
    redirect("/admin/forbidden");
  }

  if (!opts.allowUnenrolled && session.user.twoFactorEnabled === false) {
    redirect("/admin/2fa/setup");
  }

  return session;
}
