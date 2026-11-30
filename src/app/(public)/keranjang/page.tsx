import type { Metadata } from "next";

import { CartView } from "@/components/cart-view";
import { getSiteSettings } from "@/lib/settings";

// Prerendered otherwise, which would freeze the WhatsApp number and brand name
// from build time until the next deploy.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Keranjang",
  description: "Tinjau produk pilihan Anda lalu kirim pesanan melalui WhatsApp.",
  robots: { index: false, follow: true },
};

export default async function CartPage() {
  const settings = await getSiteSettings();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-brand-ink">Keranjang</h1>
      <p className="mt-1 text-sm text-brand-ink-soft">
        Periksa jumlah lalu kirim pesanan Anda melalui WhatsApp.
      </p>
      <div className="mt-8">
        <CartView
          waNumber={settings.waNumber}
          brandName={settings.brandName}
          waMessageTemplate={settings.waMessageTemplate}
        />
      </div>
    </div>
  );
}
