const LEADING_H1 = /^[ \t]{0,3}#[ \t]+[^\r\n]*(?:\r?\n|$)/;
const LEADING_BLANK_LINES = /^(?:[ \t]*\r?\n)+/;

/**
 * CMS bodies open with their own `#` title, which would render a second
 * heading right below the page's `<h1>`. Only the first line is dropped —
 * any later heading is real body content.
 */
export function stripLeadingHeading(markdown: string): string {
  return markdown.replace(LEADING_H1, "").replace(LEADING_BLANK_LINES, "");
}

/**
 * Keeps the brand in the heading without repeating it when the admin already
 * wrote it there, so "Tentang Reevene" stays as-is but "Cara Pesan" gains it.
 */
export function withBrand(heading: string, brandName: string): string {
  const title = heading.trim();
  const brand = brandName.trim();

  if (!brand) return title;
  if (!title) return brand;
  if (title.toLowerCase().includes(brand.toLowerCase())) return title;

  return `${title} · ${brand}`;
}

export function fallbackParagraph(brandName: string): string {
  const brand = brandName.trim() || "Toko ini";

  return `${brand} belum mengisi halaman ini. Silakan lihat katalog produk atau hubungi kami lewat WhatsApp.`;
}
