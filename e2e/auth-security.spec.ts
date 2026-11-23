import { expect, test } from "@playwright/test";
import mysql from "mysql2/promise";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";

/**
 * Every test gets its own `x-forwarded-for` value. Better Auth keys its
 * database rate-limit buckets by `<ip>|<path>`, so a shared address would make
 * the tests order-dependent and would leave the real localhost bucket
 * exhausted for whoever uses the dev server next.
 */
const RUN_SEED = Math.floor(Math.random() * 200);
const usedOctets = new Set<number>();

const ipFor = (label: string): string => {
  const base = [...label].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  let octet = ((base + RUN_SEED) % 200) + 1;
  while (usedOctets.has(octet)) {
    octet = (octet % 200) + 1;
  }
  usedOctets.add(octet);
  return `198.51.100.${octet}`;
};

/**
 * The throttle counters live in MySQL and outlive the process, so a second run
 * would start with the first run's buckets already full. Clearing only the
 * addresses this run owns keeps the assertion "5 failures then 429" honest
 * without touching any bucket a developer's browser might be using.
 */
async function clearBuckets(ips: string[]): Promise<void> {
  if (ips.length === 0) return;

  const db = await mysql.createConnection({
    host: process.env.E2E_DB_HOST ?? "127.0.0.1",
    port: Number(process.env.E2E_DB_PORT ?? 3307),
    user: process.env.E2E_DB_USER ?? "reevee",
    password: process.env.E2E_DB_PASSWORD ?? "devpw",
    database: process.env.E2E_DB_NAME ?? "reevene",
  });
  try {
    for (const ip of ips) {
      await db.query("DELETE FROM rateLimit WHERE `key` LIKE ?", [`${ip}|%`]);
    }
  } finally {
    await db.end();
  }
}

test.afterAll(async () => {
  await clearBuckets([...usedOctets].map((octet) => `198.51.100.${octet}`));
});

/**
 * Better Auth's CSRF guard rejects a state-changing POST that carries no
 * `Origin` header with `403 MISSING_OR_NULL_ORIGIN`. Browsers always send it, so
 * only a raw `fetch` from a test is affected — but without it every request here
 * would return 403 and the throttle assertions would never run.
 */
async function postJson(
  path: string,
  body: unknown,
  ip: string,
): Promise<{ status: number; headers: Headers; text: string }> {
  const response = await fetch(`${BASE}/api/auth${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: BASE,
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
  return { status: response.status, headers: response.headers, text: await response.text() };
}

test.describe("sign-in throttling", () => {
  test("six wrong passwords end in 429 with a retry hint", async () => {
    const ip = ipFor("wrong-password");
    await clearBuckets([ip]);
    const statuses: number[] = [];

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const result = await postJson(
        "/sign-in/email",
        { email: "admin@reevene.local", password: "definitely-not-the-password" },
        ip,
      );
      statuses.push(result.status);
      if (result.status === 429) {
        expect(result.headers.get("x-retry-after")).toMatch(/^\d+$/);
      }
    }

    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses[5]).toBe(429);
  });

  test("the throttle is keyed per client address", async () => {
    const first = ipFor("bucket-a");
    const second = ipFor("bucket-b");
    await clearBuckets([first, second]);

    for (let attempt = 0; attempt < 6; attempt += 1) {
      await postJson("/sign-in/email", { email: "admin@reevene.local", password: "nope" }, first);
    }

    const blocked = await postJson(
      "/sign-in/email",
      { email: "admin@reevene.local", password: "nope" },
      first,
    );
    const allowed = await postJson(
      "/sign-in/email",
      { email: "admin@reevene.local", password: "nope" },
      second,
    );

    expect(blocked.status).toBe(429);
    expect(allowed.status).toBe(401);
  });
});

test.describe("two-factor throttling", () => {
  test("six wrong TOTP codes end in 429", async () => {
    const ip = ipFor("wrong-totp");
    await clearBuckets([ip]);
    const statuses: number[] = [];

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const result = await postJson(
        "/two-factor/verify-totp",
        { code: String(attempt).padStart(6, "0") },
        ip,
      );
      statuses.push(result.status);
    }

    expect(statuses[5]).toBe(429);
    expect(statuses.slice(0, 5).every((status) => status >= 400 && status < 429)).toBe(true);
  });
});

test.describe("sign-up is closed", () => {
  test("the public sign-up endpoint refuses new accounts", async () => {
    const ip = ipFor("sign-up");
    await clearBuckets([ip]);

    const result = await postJson(
      "/sign-up/email",
      { email: "attacker@example.test", password: "aVeryLongPassword123", name: "Attacker" },
      ip,
    );

    expect(result.status).toBeGreaterThanOrEqual(400);
    expect(result.status).toBeLessThan(500);
    expect(result.text).toContain("EMAIL_PASSWORD_SIGN_UP_DISABLED");
  });
});

test.describe("forged session", () => {
  test("a forged cookie redirects to login instead of crashing", async ({ page }) => {
    await page.context().addCookies([
      {
        name: "better-auth.session_token",
        value: "forged-token-that-is-not-in-the-database",
        url: BASE,
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);

    const response = await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });

    expect(response?.status()).toBeLessThan(500);
    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(page.locator("#email")).toBeVisible();
  });

  test("a forged cookie never reaches the audit page", async ({ page }) => {
    await page.context().addCookies([
      {
        name: "better-auth.session_token",
        value: "forged-token-that-is-not-in-the-database",
        url: BASE,
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);

    const response = await page.goto(`${BASE}/admin/audit`, { waitUntil: "domcontentloaded" });

    expect(response?.status()).toBeLessThan(500);
    await expect(page).not.toHaveURL(/\/admin\/audit$/);
  });
});

test.describe("non-admin account", () => {
  test("a signed-in non-admin is sent to the 403 page, not the dashboard", async ({ page }) => {
    const response = await page.goto(`${BASE}/admin/login`, { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBeLessThan(500);

    // The form is client-rendered, so a submit issued before React attaches its
    // handler does nothing at all. Waiting for hydration keeps this test about
    // authorization instead of about how fast the dev server compiles.
    await page.waitForFunction(() => {
      const input = document.querySelector("#email");
      return Boolean(input && Object.keys(input).some((key) => key.startsWith("__react")));
    });

    await page.locator("#email").fill("plainuser@reevene.local");
    await page.locator("#password").fill("plainuserpass123");
    await page.getByRole("button", { name: /masuk/i }).click();

    await expect(page).toHaveURL(/\/admin\/forbidden/, { timeout: 20_000 });
    await expect(page.getByRole("heading", { name: /403/ })).toBeVisible();
  });
});
