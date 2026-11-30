# Security model — Reevene

A catalogue-and-WhatsApp storefront with a single-admin CMS. There is no checkout, no
payment processing and no customer accounts, so the assets worth protecting are the
admin session, the uploaded media, the database, and the integrity of the content shown
to visitors.

Every row below names the file that implements the control and the test that proves it.
Nothing here is aspirational: if a control is not implemented, it is not in this table.

## 1. Threat model

| # | Asset | Threat | Control | Where implemented | How verified |
| --- | --- | --- | --- | --- | --- |
| 1 | Admin session | Stolen or forged session cookie reaches the dashboard | `requireAdmin()` re-reads the session server-side on every admin render and action; `proxy.ts` is only a coarse optimistic gate | `src/lib/session.ts`, `src/proxy.ts` | `src/lib/session.test.ts`; `e2e/auth-security.spec.ts` "a forged cookie redirects to login instead of crashing" |
| 2 | Admin session | Banned account keeps using an already-issued session | Explicit `session.user.banned` check inside `requireAdmin` | `src/lib/session.ts` | `src/lib/session.test.ts` "redirects to the 403 page when an admin is banned" |
| 3 | Admin account | Credential stuffing / password brute force | Database-backed rate limit, 5 attempts per 60 s per address on `/sign-in/email` | `src/lib/auth.ts` | `e2e/auth-security.spec.ts` "six wrong passwords end in 429 with a retry hint" |
| 4 | Admin account | Plain `admin` calling the admin-plugin HTTP endpoints directly to delete, ban or mint accounts | The plugin's access-control statements grant `admin` an empty set and `super_admin` the full set; `hasPermission()` runs on every `/api/auth/admin/*` request | `src/lib/auth.ts` | `node` probe over `hasPermission` for all 14 endpoints; see section 5 |
| 5 | Admin account | Session theft via long-lived cookie | 8-hour absolute session lifetime with a 15-minute rolling refresh | `src/lib/auth.ts` (`session.expiresIn`, `updateAge`) | Configured value, asserted by `e2e/auth-security.spec.ts` session tests |
| 6 | Admin account | Account enumeration through the login form | One generic failure string for every error code; `error.code` is never read | `src/components/admin/login-form.tsx` | Reviewed in `docs/AUTHZ-MATRIX.md`; form behaviour covered by `e2e/auth-security.spec.ts` |
| 7 | Admin credentials | Password leaking into browser history, logs or Referer | Client forms declare `method="post"` so a pre-hydration submit cannot fall back to a native GET | `src/components/admin/login-form.tsx`, `src/components/admin/account-security-forms.tsx` | Manually verified: URL stays clean; recorded in `.omo/evidence/t38-secsuite/report.md` |
| 8 | Public site | Public sign-up creating an admin-capable account | Sign-up endpoint disabled | `src/lib/auth.ts` | `e2e/auth-security.spec.ts` "the public sign-up endpoint refuses new accounts" |
| 9 | Server Actions | Unauthenticated or non-admin caller mutating data | Every mutation begins with `await requireAdmin()`; `signOut` is the only documented exception | `src/app/actions/*.ts` | `src/app/actions/authz.test.ts` (31 tests, DB tripwire); `docs/AUTHZ-MATRIX.md` |
| 10 | Server Actions | Hand-crafted POST pushing an arbitrary string into a `where id = ?` | All row ids parsed through `readId` / `idListSchema` (Zod UUID), never cast | `src/lib/validation/shared.ts` | `src/app/actions/authz.test.ts`; `docs/AUTHZ-MATRIX.md` |
| 11 | Audit trail | A mutation happening with no record of who did it | `recordAudit` on all 30 mutations | `src/lib/audit.ts`, `src/app/actions/*.ts` | `docs/AUTHZ-MATRIX.md` audit column; `/admin/audit` page |
| 12 | Upload pipeline | Malicious file disguised by extension or declared MIME type | Content-sniffed magic bytes decide the type; filename and `file.type` are ignored | `src/lib/upload.ts` | `src/lib/upload.test.ts` "rejects a text file renamed to .png with BAD_TYPE", "ignores a spoofed file.type and filename" |
| 13 | Upload pipeline | Stored XSS via SVG or any non-raster image | Allow-list is JPEG/PNG/WebP only, enforced after sniffing | `src/lib/upload.ts` | `src/lib/upload.test.ts` "rejects a real GIF, which is a genuine image the allow-list excludes", "cannot be smuggled past the allow-list even when the browser claims svg" |
| 14 | Upload pipeline | Polyglot file carrying executable server code | Image is re-encoded by sharp, so trailing payload bytes never reach disk | `src/lib/upload.ts` | `src/lib/upload.test.ts` "accepts a JPEG/PHP polyglot but stores no PHP in the output" |
| 15 | Upload pipeline | Memory exhaustion from a huge or decompression-bomb image | 5 MB byte cap and 6000 px dimension cap, both clamped so callers cannot widen them | `src/lib/upload.ts` | `src/lib/upload.test.ts` "rejects a buffer over 5 MB with TOO_LARGE before sniffing", "rejects a 7000x10 PNG with TOO_LARGE_DIMENSIONS", "never widens the caps through options" |
| 16 | Upload pipeline | Orphaned file left behind when the second variant fails | Second failure triggers `deleteMedia` of the first | `src/lib/upload.ts` | `src/lib/upload.test.ts` "leaves no orphan when the second variant cannot be written" |
| 17 | Upload pipeline | EXIF metadata (GPS, camera) shipping to visitors | sharp strips metadata and bakes orientation into pixels | `src/lib/upload.ts` | `src/lib/upload.test.ts` "applies the EXIF orientation instead of copying it through" |
| 18 | Media route | Path traversal reading files outside `MEDIA_ROOT` | Key pattern is strict; raw, percent-encoded, absolute, drive-letter, UNC, backslash and NUL forms all rejected | `src/lib/media.ts` | `src/lib/media.test.ts` (18 tests, including percent-encoded, drive-letter and UNC traversal) |
| 19 | Media route | Partial file served to a visitor during a write | Write goes to a temp file then renames atomically | `src/lib/media.ts` | `src/lib/media.test.ts` "round-trips a buffer and cleans up the temp file" |
| 20 | CMS content | Stored XSS through the rich-text editor or a hand-crafted POST | DOMPurify allow-list applied on write; `h1`, `data-*`, `style`, `script`, `iframe` stripped | `src/lib/markdown.ts` | `src/lib/markdown.test.ts` (9 `sanitizePageHtml` tests); live hand-crafted POST recorded in `.omo/evidence/ckeditor/report.md` |
| 21 | Public pages | Script injection through a CMS body | Pages render the already-sanitised HTML; the sanitiser runs again on save, not on render | `src/app/(public)/tentang/page.tsx`, `src/app/(public)/cara-pesan/page.tsx` | `src/lib/markdown.test.ts`; `e2e/graceful-empty.spec.ts` |
| 22 | Visitors | Clickjacking of the admin or the storefront | `X-Frame-Options: DENY` and `frame-ancestors 'none'` | `src/proxy.ts` | `.omo/evidence/t36-headers/report.md`; header assertions in `src/proxy.ts` |
| 23 | Visitors | MIME confusion on a crafted response | `X-Content-Type-Options: nosniff` | `src/proxy.ts` | `.omo/evidence/t36-headers/report.md` |
| 24 | Visitors | Referrer leaking admin URLs to third parties | `Referrer-Policy: strict-origin-when-cross-origin` | `src/proxy.ts` | `.omo/evidence/t36-headers/report.md` |
| 25 | Visitors | Injected script in the admin area | Admin CSP with a per-request nonce and `'strict-dynamic'`; inbound CSP always overwritten | `src/proxy.ts` | `.omo/evidence/t36-headers/admin.txt` and `inbound-overwrite.txt` |
| 26 | Visitors | Unwanted device access from page script | `Permissions-Policy` denies camera, microphone, geolocation and payment | `src/proxy.ts` | `.omo/evidence/t36-headers/report.md` |
| 27 | Transport | Protocol downgrade or SSL stripping | HSTS `max-age=86400; includeSubDomains`, production only | `src/proxy.ts` | `.omo/evidence/t36-headers/public.txt` |
| 28 | Map embed | Arbitrary iframe injection through the settings field | URL must parse, be `https:`, match a Google Maps host and start with `/maps/embed` | `src/lib/contact.ts` | `src/lib/contact.test.ts`; live rejection recorded in `.omo/evidence/t33-contact/bad-map.txt` |
| 29 | Outbound messages | Header injection through a visitor's name in a `mailto:` | Name has all whitespace collapsed, so newlines cannot forge extra headers | `src/lib/contact.ts` | `src/lib/contact.test.ts` "collapses newlines so a name cannot forge mail headers" |
| 30 | Order messages | Newline injection forging extra lines in the WhatsApp order | Product names collapsed to one line before composition | `src/lib/whatsapp.ts` | `src/lib/whatsapp.test.ts` "collapses newlines in a product name so it cannot forge an extra line" |
| 31 | Cart | Tampered `localStorage` crashing the storefront | Cart payload re-validated and re-clamped on read; malformed entries dropped | `src/lib/cart.ts` | `src/lib/cart.test.ts` (30 tests); live tamper test in `.omo/evidence/cart/report.md` |
| 32 | Build artefacts | Secret embedded in a client bundle | Only server modules read secrets; no `NEXT_PUBLIC_*` variable exists | `src/env.ts` | `.omo/evidence/t39-audit/secret-scan.txt` (0 hits) and `leak-detected.txt` (scanner proven to work) |
| 33 | Repository | Secret committed to git | `.env*` ignored, with only `.env.example` allow-listed | `.gitignore` | `git check-ignore -v .env` succeeds |
| 34 | Dependencies | Known vulnerable package shipping to production | `npm audit --omit=dev --audit-level=high` must exit 0 | `package.json`, `package-lock.json` | `.omo/evidence/t39-audit/npm-audit.txt` |
| 35 | Image | Container running as root | Non-root `nextjs` user, uid 1001 | `Dockerfile` | `docker run --rm reevee:test id -u` prints 1001 (T40) |

## 2. Header policy

Implemented once in `src/proxy.ts` and applied to every non-static response.

| Header | Public pages | Admin pages |
| --- | --- | --- |
| `Content-Security-Policy` | `script-src 'self' 'unsafe-inline'` — no nonce, so pages stay statically renderable | `script-src 'self' 'nonce-…' 'strict-dynamic'` |
| `X-Content-Type-Options` | `nosniff` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | same |
| `X-Frame-Options` | `DENY` | `DENY` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=()` | same |
| `Cross-Origin-Opener-Policy` | `same-origin` | same |
| `Strict-Transport-Security` | `max-age=86400; includeSubDomains` (production only) | same |

Two deliberate decisions:

- **No nonce on public pages.** A per-request nonce makes a page uncacheable. The public
  pages are prerendered with 60-second revalidation, so they use `'unsafe-inline'`
  instead. The XSS surface there is the CMS body, which is sanitised on write.
- **`'unsafe-eval'` only outside production.** React's development build reconstructs
  component stacks with `eval()`. The directive is scoped to `!isProduction` so a
  production response never carries it.

An inbound `Content-Security-Policy` header is always overwritten, never merged.

## 3. Upload policy

`src/lib/upload.ts`, verified by `src/lib/upload.test.ts` (15 tests, 40+ assertions,
97.6% statement coverage).

- Accepted types: JPEG, PNG, WebP — decided by `fileTypeFromBuffer` magic bytes. The
  filename and the browser-supplied `file.type` are ignored.
- Caps: 5 MB and 6000 px. Both are applied with `Math.min`, so a caller cannot widen
  them by passing options.
- Every image is re-encoded by sharp into two WebP variants (1600 px and 640 px), which
  strips EXIF and neutralises polyglot payloads.
- If the second variant fails, the first is deleted so no orphan is left behind.

## 4. Authentication policy

`src/lib/auth.ts`, verified by `e2e/auth-security.spec.ts`.

| Control | Value |
| --- | --- |
| Session lifetime | 8 hours absolute, 15-minute rolling refresh |
| Sign-in throttle | 5 per 60 s per address |
| Change-password throttle | 3 per 60 s |
| Public sign-up | disabled |
| Banned accounts | rejected inside `requireAdmin`, not only at sign-in |

Throttle counters live in MySQL (`rateLimit` table), so they survive a restart.

## 5. Authorization model

Two layers, and only the second one is trusted.

1. **`src/proxy.ts`** — an optimistic cookie-presence check. It redirects a request with
   no session cookie away from `/admin/*`. It never reads the database and must never be
   treated as authorization.
2. **`src/lib/session.ts` `requireAdmin()`** — the gate for pages and Server Actions.
   Reads the session server-side and rejects a missing session, a banned user and a
   non-admin role. Every admin page and every Server Action calls it as its first
   statement. `requireSuperAdmin()` narrows the same check to `super_admin` for account
   management.

A third boundary applies to the admin plugin's own HTTP endpoints (`/api/auth/admin/*`).
They are not covered by either layer above: `proxy.ts` excludes `api` from its matcher,
and `adminMiddleware` only proves that *a* session exists. Those routes authorize through
the access-control statements in `src/lib/auth.ts`, where `admin` holds an empty
permission set and `super_admin` holds the full one. Declaring the statements is
therefore load-bearing, not decorative — a permission name missing from the statement set
is denied outright.

`signOut` is the single documented exception: it uses the caller's own session and
tolerates a null one. `docs/AUTHZ-MATRIX.md` lists all 36 exported actions with their
guard, schema, audit action and revalidated paths.

## 6. Secret management

- Secrets are read only through `src/env.ts`, which validates them at boot and refuses to
  start when one is missing or too short.
- No `NEXT_PUBLIC_*` variable exists in this project, so nothing is inlined into a client
  bundle by construction.
- `.gitignore` ignores `.env*` and allows only `.env.example`. The production
  template is documented in `docs/ENV-PRODUCTION.md` rather than shipped as a
  `.env.*` file, so no production-shaped env file exists in the repo at all.
- The Docker build stage receives no secrets; only the runner stage reads them at
  runtime.
- Rotating `BETTER_AUTH_SECRET` invalidates every session, which is the intended
  emergency response to a suspected compromise.

## 7. Dependency updates

- `npm audit --omit=dev --audit-level=high` must exit 0 before any release.
- The 4 open moderate findings are all inside `drizzle-kit`'s bundled `esbuild`, which is
  a development-only migration tool and never ships to production. Upgrading it is a
  breaking `drizzle-kit` major, so it is tracked rather than force-installed.
- Dependency bumps are reviewed as their own commit so a regression is bisectable.

## 8. Pre-launch checklist

- [ ] `npm audit --omit=dev --audit-level=high` exits 0
- [ ] `npx tsc --noEmit` clean
- [ ] `npx vitest run` fully green
- [ ] `npx playwright test` fully green
- [ ] Bundle secret scan returns 0 hits
- [ ] `BETTER_AUTH_SECRET` is a fresh 32+ character value, not the development one
- [ ] `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` is set and stable
- [ ] Admin password changed from the seeded value
- [ ] `SEED_ADMIN_*` removed from the production environment after seeding
- [ ] HSTS raised to `max-age=63072000` once HTTPS is confirmed stable
- [ ] `.env` is not inside the image and not in the repository
- [ ] Database port is not published to the host
- [ ] Media volume is a named volume, not a bind mount a rebuild could clear
- [ ] Backups of `mysql_data` and `media_data` scheduled and restore-tested
