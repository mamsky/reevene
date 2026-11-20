import { describe, expect, it } from "vitest";
import { ensureUniqueSlug, slugify } from "@/lib/slug";

describe("slugify", () => {
  it("lowercases and joins words with a single dash", () => {
    expect(slugify("Kaos Polos Putih")).toBe("kaos-polos-putih");
  });

  it("strips diacritics", () => {
    expect(slugify("Café Crème!  ")).toBe("cafe-creme");
  });

  it("replaces punctuation and collapses repeated dashes", () => {
    expect(slugify("Harga -- Murah!!! (Promo)")).toBe("harga-murah-promo");
  });

  it("trims leading and trailing dashes", () => {
    expect(slugify("  --Hoodie--  ")).toBe("hoodie");
  });

  it("caps the result at 80 characters", () => {
    const result = slugify("a".repeat(200));
    expect(result).toHaveLength(80);
    expect(result).toBe("a".repeat(80));
  });

  it("does not end with a dash when truncation lands on one", () => {
    const result = slugify(`${"a".repeat(79)} b`);
    expect(result).toHaveLength(79);
    expect(result.endsWith("-")).toBe(false);
  });

  it("drops emoji", () => {
    expect(slugify("Kaos 🧵 Premium")).toBe("kaos-premium");
  });

  it("returns an empty string when nothing survives", () => {
    expect(slugify("!!!")).toBe("");
  });
});

describe("ensureUniqueSlug", () => {
  it("returns the base slug when it is free", async () => {
    const taken = new Set<string>();
    await expect(ensureUniqueSlug("Kaos Polos", async (s) => taken.has(s))).resolves.toBe(
      "kaos-polos",
    );
  });

  it("appends an incrementing suffix while taken", async () => {
    const taken = new Set(["kaos-polos", "kaos-polos-2"]);
    await expect(ensureUniqueSlug("Kaos Polos", async (s) => taken.has(s))).resolves.toBe(
      "kaos-polos-3",
    );
  });

  it("falls back to a usable slug when the input has no slug characters", async () => {
    await expect(ensureUniqueSlug("!!!", async () => false)).resolves.toBe("item");
  });

  it("keeps the suffixed slug within 80 characters", async () => {
    const long = "a".repeat(200);
    const result = await ensureUniqueSlug(long, async (s) => s === "a".repeat(80));
    expect(result.length).toBeLessThanOrEqual(80);
    expect(result.endsWith("-2")).toBe(true);
  });
});
