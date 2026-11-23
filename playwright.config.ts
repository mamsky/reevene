import { defineConfig, devices } from "@playwright/test";

/**
 * `E2E_BASE_URL` lets the suite run against an already-running server (the dev
 * server during development, or a deployed environment); when it is unset the
 * suite boots its own production build so the run never depends on someone
 * having started `next dev` first.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./e2e",
  // The specs mutate seeded rows and then restore them, so running them in
  // parallel against one database would interleave those mutations.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  ...(process.env.E2E_BASE_URL
    ? {}
    : {
        webServer: {
          command: "npm run build && npm run start",
          url: baseURL,
          reuseExistingServer: true,
          timeout: 300_000,
        },
      }),
});
