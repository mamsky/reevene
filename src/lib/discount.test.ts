import { describe, expect, it } from "vitest";

import {
  discountAmount,
  discountLabel,
  effectivePrice,
  hasDiscount,
  normalizeDiscount,
  validateDiscountInput,
} from "@/lib/discount";

const fields = (price: number, discountType: "none" | "percent" | "amount", discountValue: number) => ({
  price,
  discountType,
  discountValue,
});

describe("hasDiscount", () => {
  it("is false when the type is none even if a value lingers", () => {
    expect(hasDiscount({ discountType: "none", discountValue: 20 })).toBe(false);
  });

  it("is false for a zero value", () => {
    expect(hasDiscount({ discountType: "percent", discountValue: 0 })).toBe(false);
  });

  it("is true for a percent or amount discount", () => {
    expect(hasDiscount({ discountType: "percent", discountValue: 20 })).toBe(true);
    expect(hasDiscount({ discountType: "amount", discountValue: 25_000 })).toBe(true);
  });
});

describe("discountAmount", () => {
  it("floors a percentage so the customer never pays a fraction of a Rupiah", () => {
    expect(discountAmount(fields(125_000, "percent", 20))).toBe(25_000);
    expect(discountAmount(fields(99_999, "percent", 33))).toBe(32_999);
  });

  it("takes a nominal amount straight off the price", () => {
    expect(discountAmount(fields(125_000, "amount", 25_000))).toBe(25_000);
  });

  it("never exceeds the price, so the result cannot go negative", () => {
    expect(discountAmount(fields(50_000, "amount", 90_000))).toBe(50_000);
    expect(effectivePrice(fields(50_000, "amount", 90_000))).toBe(0);
  });

  it("caps a percentage at 100%", () => {
    expect(discountAmount(fields(80_000, "percent", 250))).toBe(80_000);
  });

  it("is zero for no discount or a non-positive price", () => {
    expect(discountAmount(fields(125_000, "none", 20))).toBe(0);
    expect(discountAmount(fields(0, "percent", 20))).toBe(0);
  });
});

describe("effectivePrice", () => {
  it("subtracts a percentage discount", () => {
    expect(effectivePrice(fields(389_000, "percent", 15))).toBe(330_650);
  });

  it("subtracts a nominal discount", () => {
    expect(effectivePrice(fields(159_000, "amount", 40_000))).toBe(119_000);
  });

  it("returns the price untouched when there is no discount", () => {
    expect(effectivePrice(fields(89_000, "none", 0))).toBe(89_000);
  });

  it("can reach zero for a 100% discount", () => {
    expect(effectivePrice(fields(45_000, "percent", 100))).toBe(0);
  });
});

describe("discountLabel", () => {
  it("formats a percentage as a percentage", () => {
    expect(discountLabel(fields(125_000, "percent", 20))).toBe("20%");
  });

  it("formats a nominal amount as Rupiah", () => {
    expect(discountLabel(fields(125_000, "amount", 25_000))).toBe("Rp 25.000");
  });

  it("returns null when there is no discount", () => {
    expect(discountLabel(fields(125_000, "none", 0))).toBeNull();
  });
});

describe("normalizeDiscount", () => {
  it("falls back to none for an unknown type", () => {
    expect(normalizeDiscount("bogus", 20)).toEqual({ discountType: "none", discountValue: 0 });
  });

  it("zeroes the value when the type is none", () => {
    expect(normalizeDiscount("none", 20)).toEqual({ discountType: "none", discountValue: 0 });
  });

  it("truncates fractions and clamps negatives", () => {
    expect(normalizeDiscount("percent", 12.9)).toEqual({ discountType: "percent", discountValue: 12 });
    expect(normalizeDiscount("amount", -500)).toEqual({ discountType: "amount", discountValue: 0 });
  });
});

describe("validateDiscountInput", () => {
  it("accepts no discount regardless of the value", () => {
    expect(validateDiscountInput(fields(125_000, "none", 0))).toBeNull();
  });

  it("accepts a percentage between 1 and 100", () => {
    expect(validateDiscountInput(fields(125_000, "percent", 1))).toBeNull();
    expect(validateDiscountInput(fields(125_000, "percent", 100))).toBeNull();
  });

  it("rejects a percentage above 100", () => {
    expect(validateDiscountInput(fields(125_000, "percent", 101))).toContain("maksimal 100%");
  });

  it("rejects a zero or negative value", () => {
    expect(validateDiscountInput(fields(125_000, "percent", 0))).toContain("minimal 1%");
    expect(validateDiscountInput(fields(125_000, "amount", 0))).toContain("minimal Rp 1");
  });

  it("rejects a fraction", () => {
    expect(validateDiscountInput(fields(125_000, "percent", 12.5))).toContain("bilangan bulat");
  });

  it("rejects a nominal amount larger than the price", () => {
    expect(validateDiscountInput(fields(50_000, "amount", 60_000))).toContain("melebihi harga");
  });

  it("asks for a price before a nominal discount", () => {
    expect(validateDiscountInput(fields(0, "amount", 10_000))).toContain("Isi harga produk");
  });

  it("accepts a nominal amount equal to the price", () => {
    expect(validateDiscountInput(fields(50_000, "amount", 50_000))).toBeNull();
  });
});
