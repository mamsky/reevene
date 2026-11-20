import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` ships an exports map of { "react-server": empty, default:
      // throwing }. Vitest does not set the react-server condition, so importing
      // a server module under test would throw. Point it at the empty module the
      // way Next does for server components.
      "server-only": fileURLToPath(
        new URL("./node_modules/server-only/empty.js", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // src/env.ts validates on import, so unit tests need a complete env. These
    // are deliberately fake values: no test opens a database connection.
    env: {
      NODE_ENV: "test",
      DATABASE_URL: "mysql://test:test@127.0.0.1:3306/reevene_test",
      BETTER_AUTH_SECRET: "test-secret-value-that-is-long-enough-32",
      BETTER_AUTH_URL: "http://localhost:3000",
      APP_URL: "http://localhost:3000",
      MEDIA_ROOT: "./media",
      SITE_TIMEZONE: "Asia/Jakarta",
    },
    server: {
      deps: {
        inline: ["server-only"],
      },
    },
    coverage: {
      provider: "v8",
      include: ["src/lib/**/*.ts"],
      exclude: ["src/lib/**/*.test.ts", "src/lib/db/**"],
    },
  },
});
