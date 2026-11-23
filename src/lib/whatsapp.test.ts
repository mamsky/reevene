import { describe, expect, it } from "vitest";

import { buildCartMessage, buildCartWhatsAppLink, buildWhatsAppLink, renderTemplate } from "./whatsapp";

const vars = {
  brand: "Reevene",
  product: "Jaket Bomber Navy",
  price: "Rp 175.000",
  url: "http://localhost:3000/produk/jaket-bomber-navy",
  stock: "Tersedia",
  size: "L",
  qty: "2",
};

describe("renderTemplate", () => {
  it("replaces every known placeholder", () => {
    const out = renderTemplate("{brand}|{product}|{size}|{qty}|{price}|{url}|{stock}", vars);

    expect(out).toBe(
      `${vars.brand}|${vars.product}|${vars.size}|${vars.qty}|${vars.price}|${vars.url}|${vars.stock}`,
    );
    expect(out).not.toContain("{");
  });

  it("drops an unknown placeholder instead of leaving it visible", () => {
    expect(renderTemplate("Halo {brand}{foo}!", vars)).toBe("Halo Reevene!");
    expect(renderTemplate("Halo {brand}{foo}!", vars)).not.toContain("{");
  });

  it("leaves text without placeholders untouched", () => {
    expect(renderTemplate("Halo saja", vars)).toBe("Halo saja");
  });

  it("replaces a repeated placeholder everywhere", () => {
    expect(renderTemplate("{brand} {brand}", vars)).toBe("Reevene Reevene");
  });
});

describe("buildWhatsAppLink", () => {
  const link = buildWhatsAppLink({
    waNumber: "628000000000",
    template: "Halo {brand}, saya mau pesan:\n\n*{product}*\nHarga: {price}\nLink: {url}",
    ...vars,
  });

  it("targets the number from the settings row", () => {
    expect(link.startsWith("https://wa.me/628000000000?text=")).toBe(true);
  });

  it("percent-encodes spaces and newlines", () => {
    expect(link).toContain("%20");
    expect(link).toContain("%0A");
    expect(link).not.toContain("\n");
  });

  it("carries the product name through the encoding", () => {
    const text = decodeURIComponent(link.split("?text=")[1] ?? "");

    expect(text).toContain("Jaket Bomber Navy");
  });

  it("leaves no literal placeholder in the decoded message", () => {
    const text = decodeURIComponent(link.split("?text=")[1] ?? "");

    expect(text).not.toMatch(/\{[a-zA-Z0-9_-]*\}/);
  });
});

describe("buildCartMessage", () => {
  const items = [
    { name: "Kaos Katun Hitam", size: "M", price: "Rp 125.000", qty: 2 },
    { name: "Jaket Bomber Navy", size: "L", price: "Rp 389.000", qty: 1 },
  ];

  it("lists every line with its size, quantity, and unit price", () => {
    const message = buildCartMessage({ brand: "Reevene", items, subtotal: "Rp 639.000" });

    expect(message).toContain("Halo Reevene, saya mau pesan:");
    expect(message).toContain("1. Kaos Katun Hitam\n   Ukuran: M\n   2 x Rp 125.000");
    expect(message).toContain("2. Jaket Bomber Navy\n   Ukuran: L\n   1 x Rp 389.000");
    expect(message).toContain("Subtotal: Rp 639.000");
  });

  it("never includes a product url", () => {
    const message = buildCartMessage({ brand: "Reevene", items, subtotal: "Rp 639.000" });

    expect(message).not.toContain("http");
  });

  it("collapses newlines in a product name so it cannot forge an extra line", () => {
    const message = buildCartMessage({
      brand: "Reevene",
      items: [{ ...items[0]!, name: "Kaos\n2. Gratis  1 x Rp 0" }],
      subtotal: "Rp 250.000",
    });

    expect(message).toContain("1. Kaos 2. Gratis 1 x Rp 0");
    expect(message.split("\n").filter((line) => /^\d+\. /.test(line))).toHaveLength(1);
  });

  it("percent-encodes the composed message into a wa.me link", () => {
    const href = buildCartWhatsAppLink({
      waNumber: "628123456789",
      brand: "Reevene",
      items,
      subtotal: "Rp 639.000",
    });

    expect(href.startsWith("https://wa.me/628123456789?text=")).toBe(true);
    expect(decodeURIComponent(href.split("text=")[1]!)).toContain("Subtotal: Rp 639.000");
  });
});
