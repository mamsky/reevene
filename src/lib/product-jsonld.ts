import { formatRupiah } from "@/lib/format";

export const META_DESCRIPTION_LENGTH = 160;

/**
 * Search engines and social cards need a plain sentence, not Markdown syntax.
 * Stripping the markers is cheaper than running the full sanitiser here.
 */
export function toPlainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s{0,3}>\s?/gm, "")
    .replace(/^\s{0,3}(?:[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_~`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).trimEnd()}…`;
}

/**
 * CMS page bodies are stored as HTML now, so meta descriptions need the tags
 * removed and the entities decoded before they are safe to put in a `<meta>`.
 */
export function htmlToPlainText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
    .replace(/\s+/g, " ")
    .trim();
}

export type ProductJsonLdInput = {
  name: string;
  slug: string;
  description: string;
  price: number;
  stock: number;
  imageUrls: string[];
  baseUrl: string;
};

export type ProductJsonLd = {
  "@context": "https://schema.org";
  "@type": "Product";
  name: string;
  description: string;
  image: string[];
  url: string;
  offers: {
    "@type": "Offer";
    priceCurrency: "IDR";
    price: number;
    availability: string;
    url: string;
  };
};

export function buildProductJsonLd(input: ProductJsonLdInput): ProductJsonLd {
  const url = `${input.baseUrl}/produk/${input.slug}`;

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: input.name,
    description: toPlainText(input.description),
    image: input.imageUrls,
    url,
    offers: {
      "@type": "Offer",
      priceCurrency: "IDR",
      price: input.price,
      availability:
        input.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url,
    },
  };
}

/**
 * `<` must be escaped or an admin-authored `</script>` inside the description
 * closes the JSON-LD block early and the remainder is parsed as markup.
 */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/** Human-readable price label reused by the card, the detail page, and JSON-LD. */
export function priceLabel(price: number): string {
  return formatRupiah(price);
}
