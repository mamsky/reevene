import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CartProvider } from "@/components/cart-provider";
import { ProductCard } from "@/components/product-card";
import { WaOrderButton } from "@/components/wa-order-button";

const settings = {
  brandName: "Reevene",
  waNumber: "628000000000",
  waMessageTemplate: "Halo {brand}, saya mau pesan:\n\n*{product}*\nHarga: {price}\nLink: {url}",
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
});

describe("WaOrderButton", () => {
  it("renders exactly one wa.me href for an in-stock product", () => {
    const html = renderToStaticMarkup(
      createElement(WaOrderButton, { product: inStock, settings }),
    );

    expect(html.match(/https:\/\/wa\.me\//g)).toHaveLength(1);
    expect(html).toContain('href="https://wa.me/628000000000?text=');
    expect(html).toContain('data-testid="wa-order-link"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("Pesan via WA");
  });

  it("carries a decodable message naming the product and its price", () => {
    const html = renderToStaticMarkup(
      createElement(WaOrderButton, { product: inStock, settings }),
    );
    const href = /href="([^"]+)"/.exec(html)?.[1] ?? "";
    const message = decodeURIComponent(href.split("?text=")[1] ?? "");

    expect(message).toContain("Jaket Bomber Navy");
    expect(message).toContain("Rp 175.000");
    expect(message).toContain("http://localhost:3000/produk/jaket-bomber-navy");
    expect(message).not.toMatch(/\{[a-zA-Z0-9_-]*\}/);
  });

  it("uses the number from the settings row rather than a hardcoded value", () => {
    const html = renderToStaticMarkup(
      createElement(WaOrderButton, {
        product: inStock,
        settings: { ...settings, waNumber: "628123456789" },
      }),
    );

    expect(html).toContain("https://wa.me/628123456789?text=");
  });

  it("renders no link at all for a sold-out product", () => {
    const html = renderToStaticMarkup(
      createElement(WaOrderButton, { product: soldOut, settings }),
    );

    expect(html).not.toContain("wa.me");
    expect(html).not.toContain("<a ");
    expect(html).toContain("Stok habis");
    expect(html).toContain('aria-disabled="true"');
  });
});
