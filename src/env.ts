import "server-only";

import { z } from "zod";

/**
 * Fail-fast runtime environment contract.
 *
 * This is the ONLY module allowed to touch `process.env`. Everything else
 * imports `env` from here, so a missing or malformed variable crashes the
 * process at startup (or at build time) instead of surfacing as a confusing
 * runtime error deep inside a request.
 *
 * `import "server-only"` makes the Next.js bundler fail the build if any
 * client component ever imports this module, which would otherwise leak
 * secrets into the browser bundle.
 */

const envSchema = z
  .object({
    // MySQL 8.4 connection string. Drizzle and the migration runner both need
    // the `mysql://` protocol, so reject anything else here.
    DATABASE_URL: z
      .string()
      .startsWith("mysql://", "Must start with mysql://"),

    // Signing key for Better Auth sessions/cookies.
    BETTER_AUTH_SECRET: z.string().min(32),

    // Base URL Better Auth uses to build callback and cookie URLs.
    BETTER_AUTH_URL: z.url(),

    // Canonical public URL of the site, used for absolute links.
    APP_URL: z.url(),

    // Where uploaded media files live on disk.
    MEDIA_ROOT: z.string().default("/data/media"),

    // Next.js runtime mode.
    NODE_ENV: z.enum(["development", "test", "production"]),

    // Encrypts Server Actions payloads. Optional while developing, but a
    // production deployment without it silently breaks Server Actions, so the
    // refinement below refuses to boot.
    NEXT_SERVER_ACTIONS_ENCRYPTION_KEY: z.string().min(32).optional(),

    // IANA timezone used when rendering dates for the admin.
    SITE_TIMEZONE: z.string().default("Asia/Jakarta"),
  })
  .superRefine((value, ctx) => {
    if (
      value.NODE_ENV === "production" &&
      (value.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY ?? "").length === 0
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["NEXT_SERVER_ACTIONS_ENCRYPTION_KEY"],
        message: 'Required when NODE_ENV is "production" (min 32 characters)',
      });
    }
  });

/**
 * Turn a Zod error into a readable, key-by-key report instead of dumping the
 * raw issue array. Every offending key gets exactly one line, sorted so the
 * output is stable across runs.
 */
function formatEnvIssues(error: z.ZodError): string {
  const messagesByKey = new Map<string, string[]>();

  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "(root)";
    const messages = messagesByKey.get(key);

    if (messages === undefined) {
      messagesByKey.set(key, [issue.message]);
      continue;
    }

    if (!messages.includes(issue.message)) {
      messages.push(issue.message);
    }
  }

  const lines = [...messagesByKey.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, messages]) => `  - ${key}: ${messages.join("; ")}`);

  return `Invalid environment variables:\n${lines.join("\n")}`;
}

const parsed = envSchema.safeParse({
  DATABASE_URL: process.env.DATABASE_URL,
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
  APP_URL: process.env.APP_URL,
  MEDIA_ROOT: process.env.MEDIA_ROOT,
  NODE_ENV: process.env.NODE_ENV,
  NEXT_SERVER_ACTIONS_ENCRYPTION_KEY:
    process.env.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY,
  SITE_TIMEZONE: process.env.SITE_TIMEZONE,
});

if (!parsed.success) {
  throw new Error(formatEnvIssues(parsed.error));
}

export const env = Object.freeze(parsed.data);
