import { describe, expect, it } from "vitest";

import { changedFieldsOnly, diffFields } from "@/lib/audit-diff";

describe("diffFields", () => {
  it("returns only the keys whose value changed", () => {
    expect(
      diffFields({ name: "Lama", price: 100, stock: 5 }, { name: "Baru", price: 100, stock: 5 }),
    ).toEqual(["name"]);
  });

  it("detects added and removed keys", () => {
    expect(diffFields({ a: 1 }, { b: 2 })).toEqual(["a", "b"]);
  });

  it("returns an empty array for identical snapshots", () => {
    expect(diffFields({ a: 1, b: [1, 2] }, { a: 1, b: [1, 2] })).toEqual([]);
  });

  it("returns an empty array when a side is not a plain object", () => {
    expect(diffFields(null, { a: 1 })).toEqual([]);
    expect(diffFields({ a: 1 }, undefined)).toEqual([]);
    expect(diffFields([1, 2], [1, 2])).toEqual([]);
  });
});

describe("changedFieldsOnly", () => {
  it("keeps only the changed keys on both sides", () => {
    const result = changedFieldsOnly(
      { name: "Lama", price: 100 },
      { name: "Baru", price: 100 },
    );

    expect(result.before).toEqual({ name: "Lama" });
    expect(result.after).toEqual({ name: "Baru" });
  });

  it("collapses to undefined when nothing changed", () => {
    const result = changedFieldsOnly({ name: "Sama" }, { name: "Sama" });

    expect(result.before).toBeUndefined();
    expect(result.after).toBeUndefined();
  });
});
