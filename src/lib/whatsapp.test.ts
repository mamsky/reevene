import { describe, expect, it } from "vitest";

import { buildWhatsAppLink, renderTemplate } from "./whatsapp";

const vars = {
  brand: "Reevene",
  product: "Jaket Bomber Navy",
  price: "Rp 175.000",
  url: "http://localhost:3000/produk/jaket-bomber-navy",
  stock: "Tersedia",
};

describe("renderTemplate", () => {
  it("replaces every known placeholder", () => {
    const out = renderTemplate("{brand}|{product}|{price}|{url}|{stock}", vars);

    expect(out).toBe(`${vars.brand}|${vars.product}|${vars.price}|${vars.url}|${vars.stock}`);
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
