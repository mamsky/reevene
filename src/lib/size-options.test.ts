import { describe, expect, it } from "vitest";

import {
  firstAvailableSize,
  resolveSizeOptions,
  totalStockOf,
} from "@/lib/size-options";

describe("resolveSizeOptions", () => {
  it("returns the real variants when the product has any", () => {
    const sizes = [
      { size: "S", stock: 6 },
      { size: "M", stock: 10 },
    ];

    expect(resolveSizeOptions(sizes, 999)).toEqual(sizes);
  });

  it("falls back to a single All size option when there are no variants", () => {
    expect(resolveSizeOptions([], 18)).toEqual([{ size: "All size", stock: 18 }]);
  });

  it("still returns one option when both the variants and the fallback are empty", () => {
    expect(resolveSizeOptions([], 0)).toEqual([{ size: "All size", stock: 0 }]);
  });
});

describe("totalStockOf", () => {
  it("sums every size", () => {
    expect(
      totalStockOf([
        { size: "S", stock: 6 },
        { size: "M", stock: 10 },
        { size: "L", stock: 8 },
      ]),
    ).toBe(24);
  });

  it("ignores a non-finite stock instead of returning NaN", () => {
    expect(
      totalStockOf([
        { size: "S", stock: Number.NaN },
        { size: "M", stock: 4 },
      ]),
    ).toBe(4);
  });

  it("returns 0 for an empty list", () => {
    expect(totalStockOf([])).toBe(0);
  });
});

describe("firstAvailableSize", () => {
  it("skips sold-out sizes and returns the first with stock", () => {
    expect(
      firstAvailableSize([
        { size: "S", stock: 0 },
        { size: "M", stock: 3 },
      ]),
    ).toEqual({ size: "M", stock: 3 });
  });

  it("returns null when every size is sold out", () => {
    expect(firstAvailableSize([{ size: "S", stock: 0 }])).toBeNull();
  });
});
