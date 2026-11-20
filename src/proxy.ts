import { NextResponse, type NextRequest } from "next/server";

/**
 * Coarse, optimistic gate for `/admin/*`.
 *
 * This is NOT the authorization boundary. It only answers "does a session
 * cookie exist at all?", which is enough to send anonymous visitors to the
 * login page without touching the database on every navigation and prefetch.
 * Real session validation and the role check happen in `requireAdmin()`
 * (src/lib/session.ts), which every admin layout and every Server Action calls.
 *
 * This file is deliberately dependency-free: it must not import `@/env`,
 * `@/lib/auth`, or `@/lib/db`. Next compiles proxy into its own bundle that runs
 * before rendering, so pulling in the zod schema, the `server-only` guard, or
 * the MySQL pool would run on every matched request and can fail to resolve
 * under the proxy module conditions. Reading `process.env.NODE_ENV` here is the
 * single documented exception to the "env is only read in src/env.ts" rule.
 */
const SESSION_COOKIE = "better-auth.session_token";
const SECURE_SESSION_COOKIE = "__Secure-better-auth.session_token";

/**
 * Set by the two-factor plugin while a TOTP challenge is outstanding. Such a
 * visitor has this cookie and NO session cookie, so it must count as a
 * credential or the redirect below would trap them at /admin/login. better-auth
 * namespaces cookie names as `<prefix>.<name>`.
 */
const TWO_FACTOR_COOKIE = "better-auth.two_factor";
const SECURE_TWO_FACTOR_COOKIE = "__Secure-better-auth.two_factor";

/**
 * Paths that must stay reachable without a cookie, otherwise a signed-out
 * visitor could never reach the login form, and an admin mid-challenge could
 * never complete 2FA.
 */
const COOKIE_FREE_PATHS = new Set([
  "/admin/login",
  "/admin/2fa",
  "/admin/2fa/setup",
]);

export default async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const isProduction = process.env.NODE_ENV === "production";
  const hasSessionCookie =
    request.cookies.has(SESSION_COOKIE) ||
    (isProduction && request.cookies.has(SECURE_SESSION_COOKIE));
  const isMidTwoFactor =
    request.cookies.has(TWO_FACTOR_COOKIE) ||
    (isProduction && request.cookies.has(SECURE_TWO_FACTOR_COOKIE));

  if (!hasSessionCookie && !isMidTwoFactor && !COOKIE_FREE_PATHS.has(pathname)) {
    const loginUrl = new URL("/admin/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  if (isMidTwoFactor && !hasSessionCookie && pathname !== "/admin/2fa") {
    return NextResponse.redirect(new URL("/admin/2fa", request.url));
  }

  // Deliberately no "cookie present + /admin/login -> /admin" bounce. A cookie
  // can be present but invalid (expired, tampered, or from a cleared session),
  // and that bounce combined with the redirect above produced an infinite
  // /admin <-> /admin/login loop. Signed-in visitors who land on the login page
  // are sent onward by requireAdmin() in the page itself, which validates the
  // cookie against the database instead of trusting its presence.
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
