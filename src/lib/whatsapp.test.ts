import { describe, expect, it } from "vitest";

import { DEFAULT_MESSAGE_TEMPLATE, buildCartMessage, buildCartWhatsAppLink } from "./whatsapp";

const items = [
  { name: "Kaos Katun Hitam", size: "M", price: "Rp 125.000", qty: 2 },
  { name: "Jaket Bomber Navy", size: "L", price: "Rp 389.000", qty: 1 },
];

describe("buildCartMessage", () => {
  it("lists every line with its size, quantity, and unit price", () => {
    const message = buildCartMessage({
      brand: "Reevene",
      items,
      subtotal: "Rp 639.000",
      template: DEFAULT_MESSAGE_TEMPLATE,
    });

    expect(message).toContain("Halo Reevene, saya mau pesan:");
    expect(message).toContain("1. Kaos Katun Hitam\n   Ukuran: M\n   2 x Rp 125.000");
    expect(message).toContain("2. Jaket Bomber Navy\n   Ukuran: L\n   1 x Rp 389.000");
    expect(message).toContain("Subtotal: Rp 639.000");
  });

  it("handles the single item sent from a product page", () => {
    const message = buildCartMessage({
      brand: "Reevene",
      items: [{ name: "Jaket Bomber Navy", size: "M", price: "Rp 175.000", qty: 1 }],
      subtotal: "Rp 175.000",
      template: DEFAULT_MESSAGE_TEMPLATE,
    });

    expect(message).toContain("1. Jaket Bomber Navy\n   Ukuran: M\n   1 x Rp 175.000");
    expect(message).toContain("Subtotal: Rp 175.000");
  });

  it("never includes a product url", () => {
    const message = buildCartMessage({
      brand: "Reevene",
      items,
      subtotal: "Rp 639.000",
      template: DEFAULT_MESSAGE_TEMPLATE,
    });

    expect(message).not.toContain("http");
  });

  it("collapses newlines in a product name so it cannot forge an extra line", () => {
    const message = buildCartMessage({
      brand: "Reevene",
      items: [{ ...items[0]!, name: "Kaos\n2. Gratis  1 x Rp 0" }],
      subtotal: "Rp 250.000",
      template: DEFAULT_MESSAGE_TEMPLATE,
    });

    expect(message).toContain("1. Kaos 2. Gratis 1 x Rp 0");
    expect(message.split("\n").filter((line) => /^\d+\. /.test(line))).toHaveLength(1);
  });

  it("renders the admin-editable template", () => {
    const message = buildCartMessage({
      brand: "Reevene",
      items: [items[0]!],
      subtotal: "Rp 125.000",
      template: "Pesanan untuk {brand}\n{items}\nTotal {subtotal}",
    });

    expect(message).toBe(
      "Pesanan untuk Reevene\n1. Kaos Katun Hitam\n   Ukuran: M\n   2 x Rp 125.000\nTotal Rp 125.000",
    );
  });

  it("drops an unknown placeholder instead of leaving it visible", () => {
    const message = buildCartMessage({
      brand: "Reevene",
      items: [items[0]!],
      subtotal: "Rp 125.000",
      template: "{brand} {items} {subtotal} {foo}",
    });

    expect(message).not.toContain("{");
  });

  it("percent-encodes the composed message into a wa.me link", () => {
    const href = buildCartWhatsAppLink({
      waNumber: "628123456789",
      brand: "Reevene",
      items,
      subtotal: "Rp 639.000",
      template: DEFAULT_MESSAGE_TEMPLATE,
    });

    expect(href.startsWith("https://wa.me/628123456789?text=")).toBe(true);
    expect(decodeURIComponent(href.split("text=")[1]!)).toContain("Subtotal: Rp 639.000");
  });
});
