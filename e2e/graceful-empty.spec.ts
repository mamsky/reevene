import { expect, test } from "@playwright/test";

/**
 * Every content table must be empty before this spec runs, which is the
 * opposite precondition from the rest of the suite. `npm run test:e2e:empty`
 * empties them and runs only this file; `npm run db:seed` restores the site
 * afterwards. The point is to catch a route that 500s, or that renders a
 * JavaScript artefact such as `undefined`, `NaN`, or `Invalid Date`, when the
 * database has no content.
 */
const ROUTES = [
  { path: "/", label: "beranda" },
  { path: "/produk", label: "daftar produk" },
  { path: "/tentang", label: "tentang" },
  { path: "/cara-pesan", label: "cara pesan" },
  { path: "/kontak", label: "kontak" },
  { path: "/keranjang", label: "keranjang" },
] as const;

/** Values that only reach the DOM when a template interpolated a broken value. */
const BROKEN_TOKENS = ["undefined", "NaN", "Invalid Date", "[object Object]"] as const;

test.describe("graceful empty state", () => {
  for (const route of ROUTES) {
    test(`${route.label} renders with an empty database`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));

      const response = await page.goto(route.path, { waitUntil: "domcontentloaded" });

      expect(response?.status(), `${route.path} should return 200`).toBe(200);

      // The shell is what proves the layout survived, not just the page body.
      await expect(page.locator("header")).toBeVisible();
      await expect(page.locator("footer")).toBeVisible();
      await expect(page.locator("#konten")).toBeVisible();

      // Next always injects the `nextjs-portal` devtools host, so its mere
      // presence means nothing. What must be absent is its error dialog.
      await expect(page.locator("[data-nextjs-dialog]")).toHaveCount(0);
      await expect(page.getByText("Application error")).toHaveCount(0);
      expect(errors, `${route.path} should not raise an uncaught error`).toEqual([]);

      const text = (await page.locator("body").innerText()) || "";
      for (const token of BROKEN_TOKENS) {
        expect(text, `${route.path} should not render "${token}"`).not.toContain(token);
      }
    });
  }

  test("empty catalogue shows a friendly message instead of a blank grid", async ({ page }) => {
    await page.goto("/produk");

    await expect(page.getByTestId("list-empty")).toBeVisible();
    await expect(page.getByTestId("product-list")).toHaveCount(0);
  });

  test("empty home page still renders the brand and an empty note", async ({ page }) => {
    await page.goto("/");

    await expect(page.locator("header")).toContainText("Reevene");
    await expect(page.getByTestId("home-empty")).toBeVisible();
  });

  test("how-to-order page drops the step list but keeps the body", async ({ page }) => {
    await page.goto("/cara-pesan");

    await expect(page.getByTestId("order-steps")).toHaveCount(0);
    await expect(page.getByTestId("order-fallback")).toBeVisible();
  });

  test("contact page hides the map when no embed URL is configured", async ({ page }) => {
    await page.goto("/kontak");

    await expect(page.getByTestId("contact-form")).toBeVisible();
    await expect(page.getByTestId("contact-map")).toHaveCount(0);
    await expect(page.getByTestId("contact-info-empty")).toBeVisible();
  });
});
