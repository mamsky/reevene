import "server-only";

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin, twoFactor } from "better-auth/plugins";

import { env } from "@/env";
import { db } from "@/lib/db";
import * as schema from "@/lib/db/schema";

/**
 * Better Auth instance.
 *
 * `disableSignUp: true` is load-bearing: this is a single-tenant admin CMS with
 * no public registration. Accounts are created only by the seed script or by an
 * existing admin, so the `/sign-up/email` endpoint must stay closed even though
 * `emailAndPassword` is enabled.
 */
export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "mysql", schema }),
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: [env.APP_URL],

  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 12,
    requireEmailVerification: false,
  },

  session: {
    expiresIn: 60 * 60 * 8,
    updateAge: 60 * 15,
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5,
    },
  },

  advanced: {
    useSecureCookies: env.NODE_ENV === "production",
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
    },
    ipAddress: {
      ipAddressHeaders: ["x-forwarded-for", "cf-connecting-ip"],
    },
  },

  /**
   * `storage: "database"` is required, not cosmetic. The default in-memory
   * store is per-process, so a restart clears every counter and a horizontally
   * scaled deployment gives each replica its own budget — the brute-force
   * limits below would be trivially bypassed by restarting or by hitting a
   * second replica.
   */
  rateLimit: {
    enabled: true,
    storage: "database",
    modelName: "rateLimit",
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/two-factor/verify-totp": { window: 60, max: 5 },
      "/two-factor/verify-backup-code": { window: 300, max: 5 },
      "/two-factor/enable": { window: 60, max: 3 },
      "/change-password": { window: 60, max: 3 },
    },
  },

  /**
   * `nextCookies()` must be the LAST plugin. It bridges the `Set-Cookie` headers
   * that `auth.api.*` returns into Next's cookie store, which is the only way a
   * Server Action can rotate a session cookie. Without it, calling
   * `auth.api.changePassword` or `auth.api.disableTwoFactor` from an action
   * succeeds in the database while the browser keeps the old (now deleted)
   * session token, so the admin is silently logged out on the next request.
   */
  plugins: [
    admin({ defaultRole: "user", adminRoles: ["admin"] }),
    twoFactor({
      issuer: "Reevene Admin",
      totpOptions: { period: 30, digits: 6 },
      backupCodeOptions: { storeBackupCodes: "encrypted", amount: 10 },
    }),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
