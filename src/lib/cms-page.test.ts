import { describe, expect, it } from "vitest";

import { fallbackParagraph, stripLeadingHeading, withBrand } from "@/lib/cms-page";

describe("stripLeadingHeading", () => {
  it("drops a leading h1 and the blank line after it", () => {
    expect(stripLeadingHeading("# Tentang Reevene\n\nIsi halaman.")).toBe("Isi halaman.");
  });

  it("leaves later headings intact", () => {
    const body = "## Siapa Kami\n\nIsi.\n\n### Hubungi\n\nKirim pesan.";

    expect(stripLeadingHeading(body)).toBe(body);
  });

  it("drops only the first heading when several are present", () => {
    expect(stripLeadingHeading("# Judul\n\n## Sub\n\nIsi.")).toBe("## Sub\n\nIsi.");
  });

  it("handles a body that is nothing but a heading", () => {
    expect(stripLeadingHeading("# Hanya Judul")).toBe("");
  });

  it("ignores a heading that is indented too far to be a heading", () => {
    const body = "    # bukan heading";

    expect(stripLeadingHeading(body)).toBe(body);
  });

  it("leaves a body with no leading heading untouched", () => {
    expect(stripLeadingHeading("Isi langsung.")).toBe("Isi langsung.");
  });

  it("returns an empty string unchanged", () => {
    expect(stripLeadingHeading("")).toBe("");
  });
});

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
