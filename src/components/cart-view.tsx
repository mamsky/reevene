"use client";

import Link from "next/link";

import { useCart } from "@/components/cart-provider";
import { cartKey } from "@/lib/cart";
import { formatRupiah } from "@/lib/format";
import { buildCartWhatsAppLink } from "@/lib/whatsapp";

type CartViewProps = {
  waNumber: string;
  brandName: string;
  waMessageTemplate: string;
};

const STEP_CLASS =
  "flex h-8 w-8 items-center justify-center rounded-md border border-brand-gold/60 text-base font-semibold text-brand-ink-soft transition hover:bg-brand-sand disabled:cursor-not-allowed disabled:opacity-40";

export function CartView({ waNumber, brandName, waMessageTemplate }: CartViewProps) {
  const { items, count, subtotal, hydrated, updateQty, remove, clear } = useCart();

  if (!hydrated) {
    return (
      <div data-testid="cart-loading" className="py-16 text-center text-sm text-brand-ink-soft/80">
        Memuat keranjang…
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div data-testid="cart-empty" className="rounded-xl border border-dashed border-brand-gold/60 px-6 py-16 text-center">
        <p className="text-base font-medium text-brand-ink">Keranjang masih kosong.</p>
        <p className="mt-1 text-sm text-brand-ink-soft">Pilih produk terlebih dahulu untuk memesan.</p>
        <Link
          href="/produk"
          data-testid="cart-empty-link"
          className="mt-6 inline-flex items-center justify-center rounded-lg bg-brand-orange px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-orange-dark"
        >
          Lihat produk
        </Link>
      </div>
    );
  }

  const waHref = buildCartWhatsAppLink({
    waNumber,
    brand: brandName,
    template: waMessageTemplate,
    subtotal: formatRupiah(subtotal),
    items: items.map((item) => ({
      name: item.name,
      size: item.size,
      price: formatRupiah(item.price),
      qty: item.qty,
    })),
  });

  return (
    <div className="space-y-6">
      <ul data-testid="cart-items" className="divide-y divide-brand-gold/30 rounded-xl border border-brand-gold/40">
        {items.map((item) => {
          const key = cartKey(item);

          return (
            <li
              key={key}
              data-testid="cart-item"
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4"
            >
              <div className="min-w-0 sm:flex-1">
                <Link href={`/produk/${item.slug}`} className="text-sm font-medium text-brand-ink hover:underline">
                  {item.name}
                </Link>
                <p data-testid="cart-item-size" className="mt-0.5 text-sm text-brand-ink-soft">
                  Ukuran: {item.size}
                </p>
                <p className="mt-0.5 text-sm text-brand-ink-soft">{formatRupiah(item.price)}</p>
                <p data-testid="cart-item-stock" className="mt-0.5 text-xs text-brand-ink-soft/80">
                  Stok tersedia: {item.stock}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 sm:contents">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="cart-qty-dec"
                    aria-label={`Kurangi jumlah ${item.name} ukuran ${item.size}`}
                    disabled={item.qty <= 1}
                    onClick={() => updateQty(key, item.qty - 1)}
                    className={STEP_CLASS}
                  >
                    −
                  </button>
                  <span
                    data-testid="cart-qty"
                    aria-live="polite"
                    className="w-8 text-center text-sm font-semibold tabular-nums"
                  >
                    {item.qty}
                  </span>
                  <button
                    type="button"
                    data-testid="cart-qty-inc"
                    aria-label={`Tambah jumlah ${item.name} ukuran ${item.size}`}
                    disabled={item.qty >= item.stock}
                    onClick={() => updateQty(key, item.qty + 1)}
                    className={STEP_CLASS}
                  >
                    +
                  </button>
                </div>

                <p data-testid="cart-line-total" className="text-sm font-semibold text-brand-ink sm:w-28 sm:text-right">
                  {formatRupiah(item.price * item.qty)}
                </p>

                <button
                  type="button"
                  data-testid="cart-remove"
                  aria-label={`Hapus ${item.name} ukuran ${item.size}`}
                  onClick={() => remove(key)}
                  className="text-sm font-medium text-brand-ink-soft/80 transition hover:text-red-600"
                >
                  Hapus
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-brand-sand p-4">
        <div>
          <p className="text-sm text-brand-ink-soft">
            {count} item · <span data-testid="cart-subtotal">{formatRupiah(subtotal)}</span>
          </p>
          <p className="mt-1 text-xs text-brand-ink-soft/80">
            Pesanan diteruskan ke WhatsApp. Tidak ada pembayaran di situs ini.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            data-testid="cart-clear"
            onClick={() => {
              if (window.confirm("Kosongkan semua item dari keranjang?")) {
                clear();
              }
            }}
            className="text-sm font-medium text-brand-ink-soft/80 transition hover:text-red-600"
          >
            Kosongkan
          </button>
          <a
            data-testid="cart-wa-link"
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center rounded-lg bg-brand-orange px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-orange-dark"
          >
            Pesan via WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
