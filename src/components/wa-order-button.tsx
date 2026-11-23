import { env } from "@/env";
import { formatRupiah } from "@/lib/format";
import type { Product, SiteSettings } from "@/lib/db/schema";
import { buildWhatsAppLink } from "@/lib/whatsapp";

export type WaOrderButtonProps = {
  product: Pick<Product, "name" | "slug" | "price" | "stock">;
  settings: Pick<SiteSettings, "brandName" | "waNumber" | "waMessageTemplate">;
  className?: string;
};

const BASE_CLASS =
  "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition";

/**
 * Server Component: the click-to-chat URL is built during render, so the number
 * and template always reflect the current `siteSettings` row without shipping
 * the template to the browser.
 */
export function WaOrderButton({ product, settings, className = "" }: WaOrderButtonProps) {
  if (product.stock === 0) {
    return (
      <span
        data-testid="wa-order-disabled"
        aria-disabled="true"
        className={`${BASE_CLASS} cursor-not-allowed bg-neutral-200 text-neutral-500 ${className}`}
      >
        Stok habis
      </span>
    );
  }

  const href = buildWhatsAppLink({
    waNumber: settings.waNumber,
    template: settings.waMessageTemplate,
    brand: settings.brandName,
    product: product.name,
    price: formatRupiah(product.price),
    url: `${env.APP_URL}/produk/${product.slug}`,
    stock: "Tersedia",
  });

  return (
    <a
      data-testid="wa-order-link"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`${BASE_CLASS} bg-emerald-600 text-white hover:bg-emerald-700 ${className}`}
    >
      Pesan via WA
    </a>
  );
}
