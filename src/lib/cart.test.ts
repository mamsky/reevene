import { describe, expect, it } from "vitest";

import {
  addItem,
  cartKey,
  cartCount,
  cartSubtotal,
  clampQty,
  parseCart,
  removeItem,
  serializeCart,
  setQty,
  type CartItem,
} from "@/lib/cart";

const kaos = { slug: "kaos", name: "Kaos Katun Hitam", size: "M", price: 125000, stock: 24 };
const jaket = { slug: "jaket", name: "Jaket Bomber Navy", size: "L", price: 389000, stock: 7 };

const line = (overrides: Partial<CartItem> = {}): CartItem => ({
  ...kaos,
  qty: 1,
  ...overrides,
});

describe("clampQty", () => {
  it("clamps to the available stock", () => {
    expect(clampQty(5, 7)).toBe(5);
    expect(clampQty(99, 7)).toBe(7);
  });

  it("returns zero when the request cannot be satisfied", () => {
    expect(clampQty(1, 0)).toBe(0);
    expect(clampQty(0, 7)).toBe(0);
    expect(clampQty(-3, 7)).toBe(0);
    expect(clampQty(Number.NaN, 7)).toBe(0);
    expect(clampQty(Number.POSITIVE_INFINITY, 7)).toBe(0);
  });

  it("floors fractional quantities", () => {
    expect(clampQty(2.9, 7)).toBe(2);
  });
});

describe("addItem", () => {
  it("appends a new line", () => {
    const items = addItem([], kaos);

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ slug: "kaos", qty: 1 });
  });

  it("merges a duplicate slug instead of adding a second line", () => {
    const items = addItem(addItem([], kaos), kaos);

    expect(items).toHaveLength(1);
    expect(items[0]?.qty).toBe(2);
  });

  it("never exceeds the stock ceiling when merging", () => {
    const items = addItem(addItem([], jaket, 5), jaket, 5);

    expect(items).toHaveLength(1);
    expect(items[0]?.qty).toBe(7);
  });

  it("refuses to add a sold-out product", () => {
    expect(addItem([], { ...kaos, stock: 0 })).toHaveLength(0);
  });

  it("keeps other lines untouched", () => {
    const items = addItem(addItem([], kaos), jaket);

    expect(items.map((entry) => entry.slug)).toEqual(["kaos", "jaket"]);
  });
});

describe("setQty", () => {
  it("updates an existing line", () => {
    expect(setQty([line()], cartKey(kaos), 4)[0]?.qty).toBe(4);
  });

  it("clamps above the stock ceiling", () => {
    expect(setQty([line()], cartKey(kaos), 999)[0]?.qty).toBe(24);
  });

  it("removes the line when the quantity drops to zero", () => {
    expect(setQty([line()], cartKey(kaos), 0)).toHaveLength(0);
  });

  it("ignores an unknown slug", () => {
    const items = [line()];

    expect(setQty(items, cartKey({ slug: "tidak-ada", size: "M" }), 3)).toBe(items);
  });
});

describe("removeItem", () => {
  it("drops only the requested slug", () => {
    const items = addItem(addItem([], kaos), jaket);
    const next = removeItem(items, cartKey(kaos));

    expect(next.map((entry) => entry.slug)).toEqual(["jaket"]);
  });
});

describe("cartCount and cartSubtotal", () => {
  it("sums quantities, not lines", () => {
    const items = [line({ qty: 3 }), { ...jaket, qty: 2 }];

    expect(cartCount(items)).toBe(5);
  });

  it("sums price times quantity", () => {
    const items = [line({ qty: 2 }), { ...jaket, qty: 1 }];

    expect(cartSubtotal(items)).toBe(125000 * 2 + 389000);
  });

  it("is zero for an empty cart", () => {
    expect(cartCount([])).toBe(0);
    expect(cartSubtotal([])).toBe(0);
  });
});

describe("serializeCart and parseCart", () => {
  it("round-trips a cart", () => {
    const items = [line({ qty: 2 }), { ...jaket, qty: 1 }];

    expect(parseCart(serializeCart(items))).toEqual(items);
  });

  it("returns an empty cart for a missing payload", () => {
    expect(parseCart(null)).toEqual([]);
    expect(parseCart("")).toEqual([]);
  });

  it("returns an empty cart for corrupt JSON", () => {
    expect(parseCart("{not json")).toEqual([]);
  });

  it("returns an empty cart when the payload is not an array", () => {
    expect(parseCart('{"slug":"kaos"}')).toEqual([]);
  });

  it("drops entries with unusable fields", () => {
    const raw = JSON.stringify([
      { slug: "kaos", name: "Kaos", price: 125000, stock: 24, qty: 1 },
      { slug: "", name: "Tanpa slug", price: 1000, stock: 5, qty: 1 },
      { slug: "negatif", name: "Harga negatif", price: -1, stock: 5, qty: 1 },
      { slug: "pecahan", name: "Harga pecahan", price: 10.5, stock: 5, qty: 1 },
      { slug: "stok-aneh", name: "Stok aneh", price: 1000, stock: -2, qty: 1 },
      "bukan objek",
      null,
    ]);

    expect(parseCart(raw).map((entry) => entry.slug)).toEqual(["kaos"]);
  });

  it("re-clamps a tampered quantity against the stored stock", () => {
    const raw = JSON.stringify([{ slug: "jaket", name: "Jaket", price: 389000, stock: 7, qty: 999 }]);

    expect(parseCart(raw)[0]?.qty).toBe(7);
  });

  it("drops a line whose stock is zero", () => {
    const raw = JSON.stringify([{ slug: "habis", name: "Habis", price: 1000, stock: 0, qty: 3 }]);

    expect(parseCart(raw)).toEqual([]);
  });

  it("keeps only the first entry for a duplicated slug", () => {
    const raw = JSON.stringify([
      { slug: "kaos", name: "Kaos", price: 125000, stock: 24, qty: 1 },
      { slug: "kaos", name: "Kaos duplikat", price: 125000, stock: 24, qty: 9 },
    ]);
    const items = parseCart(raw);

    expect(items).toHaveLength(1);
    expect(items[0]?.qty).toBe(1);
  });
});

describe("cart hardening", () => {
  it("ignores an add with a non-positive or non-finite quantity", () => {
    const seeded = [{ slug: "kaos", name: "Kaos", size: "M", price: 1000, stock: 5, qty: 2 }];

    expect(addItem(seeded, { slug: "kaos", name: "Kaos", size: "M", price: 1000, stock: 5 }, 0)).toBe(seeded);
    expect(addItem(seeded, { slug: "kaos", name: "Kaos", size: "M", price: 1000, stock: 5 }, -3)).toBe(seeded);
    expect(addItem(seeded, { slug: "kaos", name: "Kaos", size: "M", price: 1000, stock: 5 }, Number.NaN)).toBe(
      seeded,
    );
  });

  it("rejects an unsafe-integer price so the subtotal cannot overflow", () => {
    const raw = JSON.stringify([{ slug: "a", name: "A", price: 1e308, stock: 2, qty: 2 }]);

    expect(parseCart(raw)).toEqual([]);
  });

  it("rejects a price or stock above the configured ceiling", () => {
    expect(
      parseCart(JSON.stringify([{ slug: "a", name: "A", price: 1_000_000_001, stock: 2, qty: 1 }])),
    ).toEqual([]);
    expect(
      parseCart(JSON.stringify([{ slug: "a", name: "A", price: 1000, stock: 1_000_001, qty: 1 }])),
    ).toEqual([]);
  });

  it("drops a slug containing whitespace and trims the stored fields", () => {
    expect(
      parseCart(
        JSON.stringify([{ slug: "a b", name: "A", size: "M", price: 1000, stock: 2, qty: 1 }]),
      ),
    ).toEqual([]);

    const trimmed = parseCart(
      JSON.stringify([
        { slug: "  kaos  ", name: "  Kaos  ", size: "  M  ", price: 1000, stock: 2, qty: 1 },
      ]),
    );

    expect(trimmed).toEqual([
      { slug: "kaos", name: "Kaos", size: "M", price: 1000, stock: 2, qty: 1 },
    ]);
  });

  it("treats a non-safe-integer stock as unusable rather than producing a NaN quantity", () => {
    expect(clampQty(3, Number.NaN)).toBe(0);
    expect(clampQty(3, 2.5)).toBe(0);
    expect(clampQty(3, Number.POSITIVE_INFINITY)).toBe(0);
  });

  it("caps the number of accepted lines", () => {
    const many = Array.from({ length: 150 }, (_, index) => ({
      slug: `p${index}`,
      name: `P${index}`,
      price: 1000,
      stock: 2,
      qty: 1,
    }));

    expect(parseCart(JSON.stringify(many))).toHaveLength(100);
  });
});
