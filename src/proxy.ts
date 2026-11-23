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

type CspOptions = { nonce?: string; isProduction: boolean };

/**
 * Two CSP profiles share one builder so a directive can never drift between
 * them. The admin profile gets a per-request nonce plus `strict-dynamic`, which
 * is safe because every /admin route is dynamic anyway. The public profile must
 * stay nonce-free: a nonce is a per-request value, so using it on a statically
 * prerendered page would force that page to render on every request and undo
 * the static rendering the catalog depends on.
 */
function buildCsp({ nonce, isProduction }: CspOptions): string {
  // React's development build reconstructs component stacks with eval(), so a
  // policy without 'unsafe-eval' fills the dev console with CSP errors and
  // disables the error overlay's stack traces. Production never gets it.
  const evalSource = isProduction ? "" : " 'unsafe-eval'";

  const directives = [
    "default-src 'self'",
    nonce
      ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${evalSource}`
      : `script-src 'self' 'unsafe-inline'${evalSource}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    // Turbopack's dev client opens an HMR websocket on the same host, which
    // `'self'` alone does not authorise in every engine. Widening only in
    // development keeps production connect-src pinned to same-origin.
    isProduction ? "connect-src 'self'" : "connect-src 'self' ws: wss:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    nonce ? "frame-src 'self' https://www.google.com" : "frame-src https://www.google.com",
    "upgrade-insecure-requests",
  ];

  return directives.join("; ");
}

/**
 * Writes the full security-header set onto a response. Uses `set` (never
 * `append`) so a CSP arriving on the inbound request can never be echoed back:
 * Next throws on a malformed nonce in a CSP it is asked to honour, and an
 * attacker-supplied header must not become the policy.
 */
function applySecurityHeaders(
  response: NextResponse,
  csp: string,
  isProduction: boolean,
): NextResponse {
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=()",
  );
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");

  // HSTS over plain HTTP is meaningless and would poison a developer's browser
  // for localhost, so it is production-only.
  if (isProduction) {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=86400; includeSubDomains",
    );
  }

  return response;
}

export default async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isProduction = process.env.NODE_ENV === "production";

  if (pathname.startsWith("/admin")) {
    const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
    const csp = buildCsp({ nonce, isProduction });

    const hasSessionCookie =
      request.cookies.has(SESSION_COOKIE) ||
      (isProduction && request.cookies.has(SECURE_SESSION_COOKIE));
    const isMidTwoFactor =
      request.cookies.has(TWO_FACTOR_COOKIE) ||
      (isProduction && request.cookies.has(SECURE_TWO_FACTOR_COOKIE));

    if (!hasSessionCookie && !isMidTwoFactor && !COOKIE_FREE_PATHS.has(pathname)) {
      const loginUrl = new URL("/admin/login", request.url);
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return applySecurityHeaders(
        NextResponse.redirect(loginUrl),
        csp,
        isProduction,
      );
    }

    if (isMidTwoFactor && !hasSessionCookie && pathname !== "/admin/2fa") {
      return applySecurityHeaders(
        NextResponse.redirect(new URL("/admin/2fa", request.url)),
        csp,
        isProduction,
      );
    }

    // Next reads the nonce back off the CSP *request* header and stamps it onto
    // its own script tags; the same value on the response tells the browser
    // which of those tags to trust.
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-nonce", nonce);
    requestHeaders.set("Content-Security-Policy", csp);

    // Deliberately no "cookie present + /admin/login -> /admin" bounce. A cookie
    // can be present but invalid (expired, tampered, or from a cleared session),
    // and that bounce combined with the redirect above produced an infinite
    // /admin <-> /admin/login loop. Signed-in visitors who land on the login page
    // are sent onward by requireAdmin() in the page itself, which validates the
    // cookie against the database instead of trusting its presence.
    return applySecurityHeaders(
      NextResponse.next({ request: { headers: requestHeaders } }),
      csp,
      isProduction,
    );
  }

  return applySecurityHeaders(
    NextResponse.next(),
    buildCsp({ isProduction }),
    isProduction,
  );
}

export const config = {
  matcher: [
    {
      // Static assets, the media route, and the JSON API carry no HTML document
      // to police, so skipping them keeps the proxy off the hot asset path.
      source: "/((?!api|_next/static|_next/image|media|favicon.ico).*)",
      // Prefetches are speculative; the real navigation gets the headers.
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
