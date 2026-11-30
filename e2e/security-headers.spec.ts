import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

/**
 * Every admin surface must send a signed-out visitor to the login page rather
 * than render, and the CSP must be free of violations. The console listener is
 * the only honest way to see a CSP failure: the browser blocks the resource but
 * the response is still 200, so an HTTP assertion would miss it entirely.
 */
test.describe("security headers", () => {
  test("the home page renders without any CSP violation", async ({ page }) => {
    const violations: string[] = [];
    page.on("console", (message) => {
      const text = message.text();
      if (/content security policy|csp/i.test(text)) violations.push(text);
    });
    page.on("pageerror", (error) => {
      if (/content security policy|csp/i.test(error.message)) violations.push(error.message);
    });

    const response = await page.goto("/", { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(200);

    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();

    expect(violations).toEqual([]);
  });

  test("the admin login page renders without any CSP violation", async ({ page }) => {
    const violations: string[] = [];
    page.on("console", (message) => {
      const text = message.text();
      if (/content security policy|csp/i.test(text)) violations.push(text);
    });

    const response = await page.goto("/admin/login", { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(200);

    await expect(page.locator("#email")).toBeVisible();
    expect(violations).toEqual([]);
  });

  test("the security headers are present on a public response", async ({ request }) => {
    const response = await request.get("/");
    const headers = response.headers();

    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["content-security-policy"]).toContain("object-src 'none'");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  test("a signed-out visitor is redirected away from the admin dashboard", async ({ page }) => {
    await page.context().clearCookies();

    const response = await page.goto("/admin", { waitUntil: "domcontentloaded" });

    expect(response?.status()).toBeLessThan(500);
    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(page.locator("#email")).toBeVisible();
  });

  test("an SVG upload is rejected with a visible error", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto("/admin/produk", { waitUntil: "domcontentloaded" });
    await page.getByTestId("open-create-product").click();

    const form = page.getByTestId("product-form");
    await expect(form).toBeVisible();

    await page.locator("#product-name").fill("E2E SVG Rejection");
    await page.locator("#product-price").fill("10000");
    await page.locator("#product-stock").fill("1");

    // The input's accept list hides SVG in the file picker, but a crafted
    // request can still deliver one. The server sniffs the bytes, so the file
    // is attached through setInputFiles to bypass the picker and prove the
    // server-side check is what rejects it.
    await page.getByTestId("gallery-input").setInputFiles({
      name: "evil.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
      ),
    });

    await page.getByTestId("product-submit").click();

    await expect(page.getByTestId("product-error")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("product-error")).toContainText(/JPEG, PNG, atau WebP/i);
  });
});
