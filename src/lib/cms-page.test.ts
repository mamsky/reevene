import { describe, expect, it } from "vitest";

import { fallbackParagraph, withBrand } from "@/lib/cms-page";

describe("withBrand", () => {
  it("appends the brand when the heading does not name it", () => {
    expect(withBrand("Cara Pesan", "Reevene")).toBe("Cara Pesan · Reevene");
  });

  it("does not duplicate a brand the admin already wrote", () => {
    expect(withBrand("Tentang Reevene", "Reevene")).toBe("Tentang Reevene");
  });

  it("matches the brand case-insensitively", () => {
    expect(withBrand("TENTANG REEVENE", "Reevene")).toBe("TENTANG REEVENE");
  });

  it("falls back to the brand when the heading is blank", () => {
    expect(withBrand("   ", "Reevene")).toBe("Reevene");
  });

  it("returns the heading alone when no brand is configured", () => {
    expect(withBrand("Cara Pesan", "")).toBe("Cara Pesan");
  });

  it("trims surrounding whitespace", () => {
    expect(withBrand("  Kontak  ", "Reevene")).toBe("Kontak · Reevene");
  });
});

describe("fallbackParagraph", () => {
  it("names the brand", () => {
    expect(fallbackParagraph("Reevene")).toContain("Reevene");
  });

  it("stays useful when the brand is blank", () => {
    expect(fallbackParagraph("")).toContain("Toko ini");
  });
});
