import { expect, test, type Locator } from "@playwright/test";

/**
 * The public ordering path is the only revenue path, so it is asserted end to
 * end: catalog card, product detail, and the WhatsApp deep link a customer
 * actually taps. The link is parsed rather than matched as a string because the
 * message is URL-encoded and a substring check would pass on a broken template.
 */

/**
 * The card renders two links to the same product: an image link with no text and
 * the name link. Filtering for visible text is what separates them, because the
 * image link's accessible name comes from the alt attribute and would otherwise
 * match too.
 */
function nameLink(card: Locator): Locator {
  return card.getByRole("link").filter({ hasText: /\S/ }).first();
}

test.describe("public ordering", () => {
  test("a product card leads to a detail page with name, price, and a working WhatsApp link", async ({
    page,
  }) => {
    await page.goto("/produk", { waitUntil: "domcontentloaded" });

    const firstCard = page.getByTestId("product-card").first();
    await expect(firstCard).toBeVisible();

    const cardName = (await nameLink(firstCard).textContent())?.trim() ?? "";
    expect(cardName.length).toBeGreaterThan(0);

    await nameLink(firstCard).click();
    await page.waitForURL(/\/produk\/[^/]+$/);

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(cardName);
    // The related-products grid below the hero renders the same badge testid on
    // every card, so this has to be pinned to the first (hero) match.
    await expect(
      page.getByTestId("stock-badge-in").or(page.getByTestId("stock-badge-out")).first(),
    ).toBeVisible();

    await expect(page.getByTestId("price-final").first()).toBeVisible();
    await expect(page.getByTestId("price-final").first()).toContainText("Rp");

    const waLink = page.getByTestId("wa-order-link");
    await expect(waLink).toBeVisible();
    await expect(waLink).toHaveAttribute("target", "_blank");

    const rel = (await waLink.getAttribute("rel")) ?? "";
    expect(rel).toContain("noopener");

    const href = (await waLink.getAttribute("href")) ?? "";
    expect(href.startsWith("https://wa.me/")).toBe(true);

    const message = new URL(href).searchParams.get("text") ?? "";
    expect(message).toContain(cardName);
  });

  test("the quantity chosen by the customer reaches the WhatsApp message", async ({ page }) => {
    await page.goto("/produk", { waitUntil: "domcontentloaded" });
    const firstCard = page.getByTestId("product-card").first();
    await nameLink(firstCard).click();
    await page.waitForURL(/\/produk\/[^/]+$/);

    const qty = page.getByTestId("product-qty");
    await expect(qty).toBeVisible();
    await qty.fill("3");

    // The href is recomputed from React state, so asserting on it is what proves
    // the re-render happened; reading it straight after fill would race it.
    const waLink = page.getByTestId("wa-order-link");
    await expect(waLink).toHaveAttribute("href", /Jumlah%3A%203/);

    const href = (await waLink.getAttribute("href")) ?? "";
    const message = new URL(href).searchParams.get("text") ?? "";
    expect(message).toContain("Jumlah: 3");
  });

  test("a sold-out product offers no WhatsApp link", async ({ page }) => {
    // The seeded catalog has one product whose every size is at zero stock, so
    // this asserts against real data instead of a fixture that could drift.
    await page.goto("/produk", { waitUntil: "domcontentloaded" });

    const soldOutCard = page
      .getByTestId("product-card")
      .filter({ has: page.getByTestId("stock-badge-out") })
      .first();

    await expect(soldOutCard).toBeVisible();
    await nameLink(soldOutCard).click();
    await page.waitForURL(/\/produk\/[^/]+$/);

    await expect(page.getByTestId("stock-badge-out")).toBeVisible();
    await expect(page.getByTestId("wa-order-link")).toHaveCount(0);
    await expect(page.getByTestId("wa-order-disabled")).toBeVisible();
  });
});
