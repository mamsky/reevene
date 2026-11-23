import { describe, expect, it } from "vitest";

import {
  buildProductJsonLd,
  htmlToPlainText,
  META_DESCRIPTION_LENGTH,
  serializeJsonLd,
  toPlainText,
  truncate,
} from "@/lib/product-jsonld";

const baseInput = {
  name: "Kaos Katun Hitam",
  slug: "kaos-katun-hitam",
  description: "Kaos **katun** combed 30s.\n\n- Potongan reguler\n- Warna hitam",
  price: 125000,
  stock: 24,
  imageUrls: ["http://localhost:3000/media/ab/abc.webp"],
  baseUrl: "http://localhost:3000",
};

describe("buildProductJsonLd", () => {
  it("produces a Product offer in IDR", () => {
    const jsonLd = buildProductJsonLd(baseInput);

    expect(jsonLd["@context"]).toBe("https://schema.org");
    expect(jsonLd["@type"]).toBe("Product");
    expect(jsonLd.offers["@type"]).toBe("Offer");
    expect(jsonLd.offers.priceCurrency).toBe("IDR");
    expect(jsonLd.offers.price).toBe(125000);
  });

  it("marks a stocked product as InStock and a sold-out one as OutOfStock", () => {
    expect(buildProductJsonLd(baseInput).offers.availability).toBe(
      "https://schema.org/InStock",
    );
    expect(buildProductJsonLd({ ...baseInput, stock: 0 }).offers.availability).toBe(
      "https://schema.org/OutOfStock",
    );
  });

  it("builds the canonical product URL from the base URL and slug", () => {
    const jsonLd = buildProductJsonLd(baseInput);

    expect(jsonLd.url).toBe("http://localhost:3000/produk/kaos-katun-hitam");
    expect(jsonLd.offers.url).toBe(jsonLd.url);
  });

  it("strips Markdown markers from the description", () => {
    const jsonLd = buildProductJsonLd(baseInput);

    expect(jsonLd.description).toBe("Kaos katun combed 30s. Potongan reguler Warna hitam");
    expect(jsonLd.description).not.toContain("**");
    expect(jsonLd.description).not.toContain("- ");
  });

  it("survives JSON round-tripping", () => {
    const parsed = JSON.parse(serializeJsonLd(buildProductJsonLd(baseInput)));

    expect(parsed.offers.priceCurrency).toBe("IDR");
    expect(parsed.name).toBe("Kaos Katun Hitam");
  });
});

describe("serializeJsonLd", () => {
  it("escapes every `<` so a description cannot break out of the script tag", () => {
    const serialized = serializeJsonLd({ description: "</script><script>alert(1)</script>" });

    expect(serialized).not.toContain("<");
    expect(serialized).toContain("\\u003c/script>");
  });

  it("still parses back to the original payload", () => {
    const payload = { description: "</script>", price: 1000 };
    const parsed = JSON.parse(serializeJsonLd(payload));

    expect(parsed).toEqual(payload);
  });
});

describe("toPlainText", () => {
  it("drops fenced code blocks and image syntax", () => {
    const text = toPlainText("Awal\n\n```js\nalert(1)\n```\n\n![alt](/x.png)\n\nAkhir");

    expect(text).toBe("Awal Akhir");
  });

  it("keeps link labels and discards the URLs", () => {
    expect(toPlainText("Lihat [katalog](/produk) kami")).toBe("Lihat katalog kami");
  });

  it("removes heading, blockquote, and list markers", () => {
    expect(toPlainText("## Judul\n\n> kutipan\n\n1. satu\n2. dua")).toBe(
      "Judul kutipan satu dua",
    );
  });

  it("collapses whitespace and trims the ends", () => {
    expect(toPlainText("  banyak   spasi \n\n di sini  ")).toBe("banyak spasi di sini");
  });
});

describe("truncate", () => {
  it("leaves a short string untouched", () => {
    expect(truncate("pendek", 160)).toBe("pendek");
  });

  it("caps a long string at the limit including the ellipsis", () => {
    const result = truncate("a".repeat(300), META_DESCRIPTION_LENGTH);

    expect(result).toHaveLength(META_DESCRIPTION_LENGTH);
    expect(result.endsWith("…")).toBe(true);
  });
});

describe("htmlToPlainText", () => {
  it("drops tags and keeps the text", () => {
    expect(htmlToPlainText("<h2>Judul</h2><p>Isi halaman.</p>")).toBe("Judul Isi halaman.");
  });

  it("drops a script and a style block with their contents", () => {
    const text = htmlToPlainText("<p>aman</p><script>alert(1)</script><style>p{color:red}</style>");

    expect(text).toBe("aman");
    expect(text).not.toContain("alert");
    expect(text).not.toContain("color");
  });

  it("decodes the entities a description could carry", () => {
    expect(htmlToPlainText("<p>Kopi &amp; teh &quot;enak&quot;</p>")).toBe('Kopi & teh "enak"');
  });

  it("decodes a numeric entity so it cannot smuggle markup into a meta tag", () => {
    expect(htmlToPlainText("<p>&#60;b&#62;</p>")).toBe("<b>");
  });

  it("collapses whitespace and trims the ends", () => {
    expect(htmlToPlainText("<p>  satu\n\n dua  </p>")).toBe("satu dua");
  });

  it("returns an empty string when there is no text left", () => {
    expect(htmlToPlainText("<p></p>")).toBe("");
    expect(htmlToPlainText("")).toBe("");
  });
});
