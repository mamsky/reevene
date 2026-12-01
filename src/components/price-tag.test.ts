import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PriceTag } from "@/components/price-tag";

const render = (props: Parameters<typeof PriceTag>[0]) =>
  renderToStaticMarkup(createElement(PriceTag, props));

describe("PriceTag", () => {
  it("shows only the price when there is no discount", () => {
    const html = render({ price: 175_000 });
    expect(html).toContain("Rp 175.000");
    expect(html).not.toContain('data-testid="price-original"');
    expect(html).not.toContain('data-testid="discount-badge"');
  });

  it("shows the payable price, the original and a percentage badge", () => {
    const html = render({ price: 125_000, discountType: "percent", discountValue: 20 });
    expect(html).toContain("Rp 100.000");
    expect(html).toContain('data-testid="price-original"');
    expect(html).toContain("Rp 125.000");
    expect(html).toContain("-20%");
  });

  it("shows a nominal discount badge in Rupiah", () => {
    const html = render({ price: 159_000, discountType: "amount", discountValue: 40_000 });
    expect(html).toContain("Rp 119.000");
    expect(html).toContain("-Rp 40.000");
  });

  it("treats a zero value as no discount", () => {
    const html = render({ price: 89_000, discountType: "percent", discountValue: 0 });
    expect(html).not.toContain('data-testid="discount-badge"');
    expect(html).toContain("Rp 89.000");
  });

  it("clamps an oversized amount instead of rendering a negative price", () => {
    const html = render({ price: 50_000, discountType: "amount", discountValue: 90_000 });
    expect(html).toContain("Rp 0");
    expect(html).toContain("-Rp 50.000");
  });
});
