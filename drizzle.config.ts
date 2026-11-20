import { defineConfig } from "drizzle-kit";

/**
 * drizzle-kit is a CLI, not part of the Next.js runtime, so it cannot import
 * `src/env.ts` (that module is guarded by `server-only`). It reads the same
 * variable straight from the process instead — this is the single documented
 * exception to the "only src/env.ts touches process.env" rule.
 */
export default defineConfig({
  dialect: "mysql",
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
  strict: true,
  verbose: true,
});
