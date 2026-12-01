import { expect, test, type Page } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

/**
 * A unique suffix per run keeps the suite idempotent: the product is deleted and
 * restored inside the test, but a crashed run must not leave a row that makes
 * the next run's slug collide.
 */
const RUN_ID = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
const PRODUCT_NAME = `E2E Kaos ${RUN_ID}`;
const PRODUCT_SLUG = `e2e-kaos-${RUN_ID}`;
const INITIAL_PRICE = 111_000;
const UPDATED_PRICE = 222_000;
const SIZED_NAME = `E2E Kaos Ukuran ${RUN_ID}`;
const SIZED_SLUG = `e2e-kaos-ukuran-${RUN_ID}`;
const DISCOUNT_NAME = `E2E Diskon ${RUN_ID}`;
const DISCOUNT_SLUG = `e2e-diskon-${RUN_ID}`;
const DISCOUNT_PRICE = 200_000;

async function openProductAdmin(page: Page): Promise<void> {
  await page.goto("/admin/produk", { waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("product-table")).toBeVisible();
}

/**
 * Creates the product and returns once the modal has closed.
 *
 * The modal closes only after the action reports success, so waiting for the
 * table to show the new row is what proves the create actually committed
 * instead of merely clearing the form.
 */
async function createProduct(page: Page): Promise<void> {
  await page.getByTestId("open-create-product").click();

  const form = page.getByTestId("product-form");
  await expect(form).toBeVisible();

  await page.locator("#product-name").fill(PRODUCT_NAME);
  await page.locator("#product-price").fill(String(INITIAL_PRICE));
  await page.locator("#product-stock").fill("7");

  // A real PNG is attached because the create path runs every upload through
  // sharp; an invalid buffer would fail for the wrong reason and leave the
  // "appears on the public catalog" assertion untested.
  await page.getByTestId("gallery-input").setInputFiles({
    name: "produk.png",
    mimeType: "image/png",
    buffer: onePixelPng(),
  });
  await expect(page.getByTestId("gallery-item-0")).toBeVisible();

  await page.getByTestId("product-submit").click();
  await expect(page.getByTestId("product-modal")).toBeHidden({ timeout: 60_000 });
  await expect(page.getByTestId(`product-row-${PRODUCT_SLUG}`)).toBeVisible({ timeout: 30_000 });
}

function onePixelPng(): Buffer {
  return Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
}

async function openEditModal(page: Page): Promise<void> {
  await page.getByTestId(`edit-product-${PRODUCT_SLUG}`).click();
  const form = page.getByTestId("product-form");
  await expect(form).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#product-name")).toHaveValue(PRODUCT_NAME);
}

test.describe("admin product crud", () => {
  test("create, publish, edit, soft-delete, and restore a product", async ({ page }) => {
    await loginAsAdmin(page);
    await openProductAdmin(page);

    await test.step("create the product", async () => {
      await createProduct(page);
    });

    await test.step("the product is visible on the public catalog", async () => {
      await page.goto(`/produk/${PRODUCT_SLUG}`, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(PRODUCT_NAME);

      await page.goto("/produk", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("link", { name: PRODUCT_NAME }).first()).toBeVisible();
    });

    await test.step("edit the price", async () => {
      await openProductAdmin(page);
      await openEditModal(page);
      await page.locator("#product-price").fill(String(UPDATED_PRICE));
      await page.getByTestId("product-submit").click();
      await expect(page.getByTestId("product-modal")).toBeHidden({ timeout: 60_000 });
    });

    await test.step("the public page shows the new price", async () => {
      await page.goto(`/produk/${PRODUCT_SLUG}`, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(PRODUCT_NAME);
      await expect(page.locator("main")).toContainText("222.000");
    });

    await test.step("soft-delete moves it to the trash", async () => {
      await openProductAdmin(page);

      // The delete control is a plain form submit guarded by window.confirm,
      // so the dialog has to be accepted or the navigation never happens.
      page.once("dialog", (dialog) => void dialog.accept());
      await page.getByTestId(`delete-product-${PRODUCT_SLUG}`).click();

      await expect(page.getByTestId(`product-row-${PRODUCT_SLUG}`)).toHaveCount(0, {
        timeout: 30_000,
      });

      await page.goto("/produk", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("link", { name: PRODUCT_NAME })).toHaveCount(0);
    });

    await test.step("restore it from the trash", async () => {
      await page.goto("/admin/sampah", { waitUntil: "domcontentloaded" });
      await expect(page.getByTestId("trash-table")).toBeVisible();

      const row = page.getByTestId(`trash-row-${PRODUCT_SLUG}`);
      await expect(row).toBeVisible();

      await row.getByRole("button", { name: /pulihkan/i }).click();
      await expect(page.getByTestId(`trash-row-${PRODUCT_SLUG}`)).toHaveCount(0, {
        timeout: 30_000,
      });

      await page.goto("/produk", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("link", { name: PRODUCT_NAME }).first()).toBeVisible();
    });

    await test.step("clean up so a re-run starts from the same state", async () => {
      await openProductAdmin(page);
      page.once("dialog", (dialog) => void dialog.accept());
      await page.getByTestId(`delete-product-${PRODUCT_SLUG}`).click();
      await expect(page.getByTestId(`product-row-${PRODUCT_SLUG}`)).toHaveCount(0, {
        timeout: 30_000,
      });
    });
  });
});

test.describe("admin product sizes", () => {
  /**
   * Regression: the base stock input is not rendered once a size row exists, so
   * a validator that always demanded `stock` rejected every sized product with
   * "Stok wajib diisi" even though the sizes carried the stock.
   */
  test("creates a product whose stock lives in its sizes", async ({ page }) => {
    await loginAsAdmin(page);
    await openProductAdmin(page);
    await page.getByTestId("open-create-product").click();

    const form = page.getByTestId("product-form");
    await expect(form).toBeVisible();

    await page.locator("#product-name").fill(SIZED_NAME);
    await page.locator("#product-price").fill("99000");
    await page.getByTestId("add-size").click();
    await page.getByTestId("add-size").click();
    await page.getByTestId("size-name-0").fill("M");
    await page.getByTestId("size-stock-0").fill("2");
    await page.getByTestId("size-name-1").fill("S");
    await page.getByTestId("size-stock-1").fill("3");

    await expect(page.locator("#product-stock")).toHaveCount(0);
    await expect(page.getByTestId("size-total")).toHaveText("Total stok: 5");

    await page.getByTestId("product-submit").click();
    await expect(page.getByTestId("product-modal")).toBeHidden({ timeout: 60_000 });
    await expect(page.getByTestId(`product-row-${SIZED_SLUG}`)).toBeVisible({ timeout: 30_000 });

    await page.goto(`/produk/${SIZED_SLUG}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(SIZED_NAME);
    await expect(page.getByTestId("stock-badge-in").first()).toContainText("5");

    await openProductAdmin(page);
    page.once("dialog", (dialog) => void dialog.accept());
    await page.getByTestId(`delete-product-${SIZED_SLUG}`).click();
    await expect(page.getByTestId(`product-row-${SIZED_SLUG}`)).toHaveCount(0, { timeout: 30_000 });
  });
});

test.describe("admin product discount", () => {
  test("a percentage discount lowers the price on the public page", async ({ page }) => {
    await loginAsAdmin(page);
    await openProductAdmin(page);
    await page.getByTestId("open-create-product").click();

    await expect(page.getByTestId("product-form")).toBeVisible();
    await page.locator("#product-name").fill(DISCOUNT_NAME);
    await page.locator("#product-price").fill(String(DISCOUNT_PRICE));

    await page.locator("#product-discountType").selectOption("percent");
    await page.locator("#product-discountValue").fill("25");
    await expect(page.getByTestId("discount-preview")).toContainText("Rp 150.000");

    await page.locator("#product-stock").fill("4");
    await page.getByTestId("gallery-input").setInputFiles({
      name: "diskon.png",
      mimeType: "image/png",
      buffer: onePixelPng(),
    });
    await expect(page.getByTestId("gallery-item-0")).toBeVisible();

    await page.getByTestId("product-submit").click();
    await expect(page.getByTestId("product-modal")).toBeHidden({ timeout: 60_000 });
    await expect(page.getByTestId(`product-row-${DISCOUNT_SLUG}`)).toBeVisible({ timeout: 30_000 });

    await test.step("the public page shows both prices", async () => {
      await page.goto(`/produk/${DISCOUNT_SLUG}`, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(DISCOUNT_NAME);
      await expect(page.getByTestId("price-final")).toHaveText("Rp 150.000");
      await expect(page.getByTestId("price-original")).toHaveText("Rp 200.000");
      await expect(page.getByTestId("discount-badge")).toContainText("25%");
    });

    await test.step("structured data advertises the payable price", async () => {
      const jsonLd = await page.getByTestId("product-jsonld").textContent();
      expect(JSON.parse(jsonLd ?? "{}").offers.price).toBe(150_000);
    });

    await test.step("the home page promotes it in the discount section", async () => {
      await page.goto("/", { waitUntil: "domcontentloaded" });
      const section = page.getByTestId("discount-section");
      await expect(section).toBeVisible({ timeout: 30_000 });
      await expect(section.getByRole("link", { name: DISCOUNT_NAME })).toBeVisible();

      await page.getByTestId("discount-see-all").click();
      await page.waitForURL(/diskon=1/);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Produk Diskon");
      await expect(page.getByTestId("product-list")).toContainText(DISCOUNT_NAME);
    });

    await test.step("the edit modal restores the saved discount", async () => {
      await openProductAdmin(page);
      await page.getByTestId(`edit-product-${DISCOUNT_SLUG}`).click();
      await expect(page.getByTestId("product-form")).toBeVisible({ timeout: 30_000 });
      await expect(page.locator("#product-discountType")).toHaveValue("percent");
      await expect(page.locator("#product-discountValue")).toHaveValue("25");
    });

    await test.step("switching the discount off clears it", async () => {
      await page.locator("#product-discountType").selectOption("none");
      await page.getByTestId("product-submit").click();
      await expect(page.getByTestId("product-modal")).toBeHidden({ timeout: 60_000 });

      await page.goto(`/produk/${DISCOUNT_SLUG}`, { waitUntil: "domcontentloaded" });
      await expect(page.getByTestId("price-final")).toHaveText("Rp 200.000");
      await expect(page.getByTestId("price-original")).toHaveCount(0);
    });

    await test.step("clean up", async () => {
      await openProductAdmin(page);
      page.once("dialog", (dialog) => void dialog.accept());
      await page.getByTestId(`delete-product-${DISCOUNT_SLUG}`).click();
      await expect(page.getByTestId(`product-row-${DISCOUNT_SLUG}`)).toHaveCount(0, { timeout: 30_000 });
    });
  });
});
