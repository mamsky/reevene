import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CartProvider } from "@/components/cart-provider";
import { ProductCard } from "@/components/product-card";
import { ProductPurchase } from "@/components/product-purchase";

const settings = {
  brandName: "Reevene",
  waNumber: "628000000000",
  waMessageTemplate: "Halo {brand}, saya mau pesan:\n\n*{product}*\nUkuran: {size}\nJumlah: {qty}\nHarga: {price}",
  appUrl: "http://localhost:3000",
};

const inStock = { name: "Jaket Bomber Navy", slug: "jaket-bomber-navy", price: 175000, stock: 7 };
const soldOut = { name: "Topi Sold Out", slug: "topi-sold-out", price: 90000, stock: 0 };

const image = {
  storageKey: "4d/4d51b814-0000-4000-8000-000000000000.webp",
  width: 1600,
  height: 1600,
  alt: "Jaket bomber navy",
};

const render = (ui: React.ReactElement) =>
  renderToStaticMarkup(createElement(CartProvider, null, ui));

const renderPurchase = (sizes: { size: string; stock: number }[], fallbackStock: number) =>
  render(
    createElement(ProductPurchase, {
      slug: inStock.slug,
      name: inStock.name,
      price: inStock.price,
      sizes,
      fallbackStock,
      appUrl: settings.appUrl,
      brandName: settings.brandName,
      waNumber: settings.waNumber,
      waMessageTemplate: settings.waMessageTemplate,
    }),
  );

describe("ProductCard", () => {
  it("renders the primary image with a srcSet, sizes and intrinsic dimensions", () => {
    const html = render(createElement(ProductCard, { product: inStock, image }));

    expect(html).toContain('srcSet="/media/4d/4d51b814-0000-4000-8000-000000000000.webp 1600w');
    expect(html).toContain("/media/4d/4d51b814-0000-4000-8000-000000000000-sm.webp 640w");
    expect(html).toContain('sizes="(max-width: 640px) 50vw, 25vw"');
    expect(html).toContain('width="1600"');
    expect(html).toContain('height="1600"');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('decoding="async"');
  });

  it("shows the formatted price and an in-stock badge", () => {
    const html = render(createElement(ProductCard, { product: inStock, image }));

    expect(html).toContain("Rp 175.000");
    expect(html).toContain("Tersedia");
    expect(html).not.toContain("Stok habis");
  });

  it("renders a neutral placeholder instead of an img when there is no image", () => {
    const html = render(createElement(ProductCard, { product: inStock }));

    expect(html).toContain('data-testid="product-image-placeholder"');
    expect(html).not.toContain("<img");
  });

  it("marks a sold-out product with the out-of-stock badge", () => {
    const html = render(createElement(ProductCard, { product: soldOut, image }));

    expect(html).toContain("Stok habis");
    expect(html).not.toContain("Tersedia");
  });

  it("sums variant stock for the badge instead of trusting the aggregate column", () => {
    const html = render(
      createElement(ProductCard, {
        product: { ...inStock, stock: 999 },
        image,
        sizes: [
          { size: "M", stock: 3 },
          { size: "L", stock: 4 },
        ],
      }),
    );

    expect(html).toContain("Tersedia");
    expect(html).toContain("7 unit");
    expect(html).not.toContain("999");
  });

  it("offers a size picker instead of an inline select when there are variants", () => {
    const html = render(
      createElement(ProductCard, {
        product: inStock,
        image,
        sizes: [
          { size: "M", stock: 3 },
          { size: "L", stock: 4 },
        ],
      }),
    );

    expect(html).toContain('data-testid="add-to-cart-open-picker"');
    expect(html).toContain('data-testid="size-picker"');
    expect(html).toContain('data-testid="size-choice-M"');
    expect(html).toContain('data-testid="size-choice-L"');
    expect(html).not.toContain('data-testid="card-size-select"');
  });

  it("adds straight to the cart when the product has a single size", () => {
    const html = render(
      createElement(ProductCard, {
        product: inStock,
        image,
        sizes: [{ size: "All size", stock: 18 }],
      }),
    );

    expect(html).toContain('data-testid="add-to-cart"');
    expect(html).not.toContain('data-testid="add-to-cart-open-picker"');
  });

  it("marks a sold-out size inside the picker and shows the remaining count", () => {
    const html = render(
      createElement(ProductCard, {
        product: inStock,
        image,
        sizes: [
          { size: "M", stock: 0 },
          { size: "L", stock: 4 },
        ],
      }),
    );

    expect(html).toContain('data-testid="size-choice-stock-M"');
    expect(html).toContain("Habis");
    expect(html).toContain("4 unit");
    expect(/data-testid="size-choice-M"[^>]*/.exec(html)?.[0] ?? "").toContain("disabled");
  });

  it("treats an all-zero variant set as sold out", () => {
    const html = render(
      createElement(ProductCard, {
        product: { ...inStock, stock: 50 },
        image,
        sizes: [
          { size: "M", stock: 0 },
          { size: "L", stock: 0 },
        ],
      }),
    );

    expect(html).toContain("Stok habis");
  });
});

describe("ProductPurchase", () => {
  it("lists every size with its own remaining quantity", () => {
    const html = renderPurchase(
      [
        { size: "M", stock: 3 },
        { size: "L", stock: 0 },
      ],
      3,
    );

    expect(html).toContain('data-testid="size-availability"');
    expect(html).toContain('data-testid="size-stock-M"');
    expect(html).toContain("3 unit");
    expect(html).toContain('data-testid="size-stock-L"');
    expect(html).toContain("Habis");
  });

  it("disables a size that has no stock left", () => {
    const html = renderPurchase(
      [
        { size: "M", stock: 3 },
        { size: "L", stock: 0 },
      ],
      3,
    );

    const soldOutOption = /data-testid="size-option-L"[^>]*/.exec(html)?.[0] ?? "";

    expect(soldOutOption).toContain("disabled");
  });

  it("builds a wa.me link whose message carries size and quantity but no url", () => {
    const html = renderPurchase([{ size: "M", stock: 3 }], 3);
    const href = /href="([^"]+)"/.exec(html)?.[1] ?? "";
    const message = decodeURIComponent(href.split("?text=")[1] ?? "");

    expect(href).toContain("https://wa.me/628000000000?text=");
    expect(message).toContain("Jaket Bomber Navy");
    expect(message).toContain("Ukuran: M");
    expect(message).toContain("Jumlah: 1");
    expect(message).toContain("Rp 175.000");
    expect(message).not.toContain("http://localhost:3000/produk/");
    expect(message).not.toMatch(/\{[a-zA-Z0-9_-]*\}/);
  });

  it("falls back to a single All size option when the product has no variants", () => {
    const html = renderPurchase([], 7);

    expect(html).not.toContain('data-testid="size-availability"');
    expect(html).toContain('data-testid="wa-order-link"');
    expect(html).toContain("Maksimal 7 unit");
  });

  it("renders no wa.me link at all when the selected size is out of stock", () => {
    const html = renderPurchase([{ size: "M", stock: 0 }], 0);

    expect(html).not.toContain("wa.me");
    expect(html).toContain('data-testid="wa-order-disabled"');
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain('data-testid="add-to-cart-disabled"');
  });

  it("uses the number from the settings row rather than a hardcoded value", () => {
    const html = render(
      createElement(ProductPurchase, {
        slug: inStock.slug,
        name: inStock.name,
        price: inStock.price,
        sizes: [{ size: "M", stock: 3 }],
        fallbackStock: 3,
        appUrl: settings.appUrl,
        brandName: settings.brandName,
        waNumber: "628123456789",
        waMessageTemplate: settings.waMessageTemplate,
      }),
    );

    expect(html).toContain("https://wa.me/628123456789?text=");
  });
});
