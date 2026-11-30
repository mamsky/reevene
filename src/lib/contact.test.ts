import { describe, expect, it } from "vitest";

import {
  buildContactMailtoLink,
  buildContactMessage,
  buildContactWhatsAppLink,
  isContactFormReady,
  isSafeMapsEmbedUrl,
  normalizeContactMessage,
  normalizeContactName,
  normalizeMapsEmbedInput,
  telHref,
} from "@/lib/contact";

describe("normalizeContactName", () => {
  it("collapses newlines so a name cannot forge mail headers", () => {
    expect(normalizeContactName("Budi\nBcc: evil@example.com")).toBe(
      "Budi Bcc: evil@example.com",
    );
  });

  it("trims and caps the length", () => {
    expect(normalizeContactName("   Budi   ")).toBe("Budi");
    expect(normalizeContactName("a".repeat(200))).toHaveLength(80);
  });
});

describe("normalizeContactMessage", () => {
  it("keeps internal newlines because a message is multi-line by nature", () => {
    expect(normalizeContactMessage("  baris satu\nbaris dua  ")).toBe("baris satu\nbaris dua");
  });

  it("caps the length", () => {
    expect(normalizeContactMessage("a".repeat(2000))).toHaveLength(1000);
  });
});

describe("isContactFormReady", () => {
  it("requires both fields", () => {
    expect(isContactFormReady("Budi", "Halo")).toBe(true);
    expect(isContactFormReady("", "Halo")).toBe(false);
    expect(isContactFormReady("Budi", "   ")).toBe(false);
    expect(isContactFormReady("   ", "   ")).toBe(false);
  });
});

describe("buildContactMessage", () => {
  it("greets with the brand and signs with the visitor name", () => {
    expect(buildContactMessage({ brand: "Reevene", name: "Budi", message: "Stok masih ada?" })).toBe(
      "Halo Reevene, saya Budi.\n\nStok masih ada?",
    );
  });
});

describe("isSafeMapsEmbedUrl", () => {
  it("accepts a google maps embed url", () => {
    expect(isSafeMapsEmbedUrl("https://www.google.com/maps/embed?pb=abc")).toBe(true);
    expect(isSafeMapsEmbedUrl("https://google.co.id/maps/embed?pb=abc")).toBe(true);
  });

  it("accepts the legacy output=embed form", () => {
    expect(isSafeMapsEmbedUrl("https://www.google.com/maps?q=-6.2,106.8&output=embed")).toBe(true);
  });

  it("rejects non-https, javascript:, and lookalike hosts", () => {
    expect(isSafeMapsEmbedUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeMapsEmbedUrl("http://www.google.com/maps/embed?pb=abc")).toBe(false);
    expect(isSafeMapsEmbedUrl("https://www.google.com.evil.test/maps/embed")).toBe(false);
    expect(isSafeMapsEmbedUrl("https://evil.test/maps/embed")).toBe(false);
  });

  it("rejects a non-embed google maps path", () => {
    expect(isSafeMapsEmbedUrl("https://www.google.com/maps/place/Jakarta")).toBe(false);
    expect(isSafeMapsEmbedUrl("https://www.google.com/maps?q=Jakarta")).toBe(false);
  });

  it("rejects null, empty, and padded values", () => {
    expect(isSafeMapsEmbedUrl(null)).toBe(false);
    expect(isSafeMapsEmbedUrl(undefined)).toBe(false);
    expect(isSafeMapsEmbedUrl("")).toBe(false);
    expect(isSafeMapsEmbedUrl(" https://www.google.com/maps/embed?pb=abc")).toBe(false);
  });
});

describe("normalizeMapsEmbedInput", () => {
  const src = "https://www.google.com/maps/embed?pb=abc&output=embed";

  it("extracts the src from a pasted iframe tag", () => {
    expect(
      normalizeMapsEmbedInput(
        `<iframe src="https://www.google.com/maps/embed?pb=abc&amp;output=embed" width="600" height="450" style="border:0;" loading="lazy"></iframe>`,
      ),
    ).toBe(src);
  });

  it("strips wrapping quotes from a copied attribute value", () => {
    expect(normalizeMapsEmbedInput(`"${src}"`)).toBe(src);
    expect(normalizeMapsEmbedInput(`'${src}'`)).toBe(src);
  });

  it("leaves a plain url untouched", () => {
    expect(normalizeMapsEmbedInput(src)).toBe(src);
    expect(normalizeMapsEmbedInput(`  ${src}  `)).toBe(src);
  });
});

describe("telHref", () => {
  it("keeps the display value but strips separators for the href", () => {
    expect(telHref("+62 812-3456-7890")).toBe("tel:+6281234567890");
    expect(telHref("(021) 555-1234")).toBe("tel:0215551234");
  });

  it("returns null when there is nothing dialable", () => {
    expect(telHref(null)).toBeNull();
    expect(telHref("")).toBeNull();
    expect(telHref("tidak ada")).toBeNull();
  });
});

describe("buildContactWhatsAppLink", () => {
  it("percent-encodes the composed message", () => {
    const href = buildContactWhatsAppLink({
      waNumber: "628000000000",
      brand: "Reevene",
      name: "Budi",
      message: "Stok masih ada?",
    });

    expect(href).toBe(
      `https://wa.me/628000000000?text=${encodeURIComponent(
        "Halo Reevene, saya Budi.\n\nStok masih ada?",
      )}`,
    );
    expect(href).toContain("Stok%20masih%20ada%3F");
  });

  it("returns null for an invalid number instead of building a broken link", () => {
    expect(
      buildContactWhatsAppLink({ waNumber: "", brand: "R", name: "B", message: "M" }),
    ).toBeNull();
    expect(
      buildContactWhatsAppLink({ waNumber: "+628000000000", brand: "R", name: "B", message: "M" }),
    ).toBeNull();
  });
});

describe("buildContactMailtoLink", () => {
  it("builds a subject and body", () => {
    const href = buildContactMailtoLink({
      email: "halo@example.com",
      brand: "Reevene",
      name: "Budi",
      message: "Stok masih ada?",
    });

    expect(href?.startsWith("mailto:halo@example.com?")).toBe(true);
    expect(href).toContain("subject=Pesan%20dari%20Budi");
    expect(href).toContain(encodeURIComponent("Halo Reevene, saya Budi."));
  });

  it("returns null without a usable email", () => {
    expect(
      buildContactMailtoLink({ email: null, brand: "R", name: "B", message: "M" }),
    ).toBeNull();
    expect(
      buildContactMailtoLink({ email: "bukan-email", brand: "R", name: "B", message: "M" }),
    ).toBeNull();
  });
});
