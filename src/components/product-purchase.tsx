"use client";

import { useMemo, useState } from "react";

import { AddToCartButton } from "@/components/add-to-cart-button";
import { formatRupiah } from "@/lib/format";
import { buildCartWhatsAppLink } from "@/lib/whatsapp";

export type SizeOption = { size: string; stock: number };

export type ProductPurchaseProps = {
  slug: string;
  name: string;
  price: number;
  sizes: SizeOption[];
  /** Used when the product has no variant rows, so the aggregate stock applies. */
  fallbackStock: number;
  brandName: string;
  waNumber: string;
  waMessageTemplate: string;
  className?: string;
};

const BASE_CLASS =
  "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition";

export function ProductPurchase({
  slug,
  name,
  price,
  sizes,
  fallbackStock,
  brandName,
  waNumber,
  waMessageTemplate,
  className = "",
}: ProductPurchaseProps) {
  const options = useMemo<SizeOption[]>(
    () => (sizes.length > 0 ? sizes : [{ size: "All size", stock: fallbackStock }]),
    [sizes, fallbackStock],
  );

  const [selected, setSelected] = useState(
    () => options.find((item) => item.stock > 0)?.size ?? options[0]?.size ?? "All size",
  );
  const [rawQty, setRawQty] = useState("1");

  const active = options.find((item) => item.size === selected) ?? options[0] ?? { size: "All size", stock: 0 };
  const soldOut = active.stock === 0;
  const parsedQty = Number(rawQty);
  const qty = Number.isFinite(parsedQty) ? Math.min(Math.max(1, Math.floor(parsedQty)), active.stock) : 1;

  const waHref = soldOut
    ? null
    : buildCartWhatsAppLink({
        waNumber,
        template: waMessageTemplate,
        brand: brandName,
        items: [{ name, size: active.size, price: formatRupiah(price), qty }],
        subtotal: formatRupiah(price * qty),
      });

  return (
    <div className={`space-y-5 ${className}`}>
      {sizes.length > 0 ? (
        <div data-testid="size-availability">
          <p className="mb-2 text-sm font-medium text-brand-ink-soft">Pilih ukuran</p>
          <ul className="flex flex-wrap gap-2">
            {options.map((item) => {
              const isActive = item.size === active.size;
              const isOut = item.stock === 0;

              return (
                <li key={item.size}>
                  <button
                    type="button"
                    data-testid={`size-option-${item.size}`}
                    aria-pressed={isActive}
                    disabled={isOut}
                    onClick={() => {
                      setSelected(item.size);
                      setRawQty("1");
                    }}
                    className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left text-sm transition ${
                      isActive
                        ? "border-brand-orange bg-brand-orange text-white"
                        : isOut
                          ? "cursor-not-allowed border-brand-gold/40 bg-brand-sand text-brand-ink-soft/60"
                          : "border-brand-gold/60 bg-brand-cream text-brand-ink hover:border-brand-orange"
                    }`}
                  >
                    <span className="font-semibold">{item.size}</span>
                    <span
                      data-testid={`size-stock-${item.size}`}
                      className={`text-xs ${isActive ? "text-brand-cream/80" : isOut ? "text-brand-ink-soft/60" : "text-brand-ink-soft/80"}`}
                    >
                      {isOut ? "Habis" : `${item.stock} unit`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {soldOut ? null : (
        <div>
          <label htmlFor="product-qty" className="mb-2 block text-sm font-medium text-brand-ink-soft">
            Jumlah
          </label>
          <input
            id="product-qty"
            data-testid="product-qty"
            type="number"
            min={1}
            max={active.stock}
            step={1}
            value={rawQty}
            onChange={(event) => setRawQty(event.target.value)}
            onBlur={() => setRawQty(String(qty))}
            className="w-28 rounded-md border border-brand-gold/60 px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
          />
          <p data-testid="product-qty-hint" className="mt-1 text-xs text-brand-ink-soft/80">
            Maksimal {active.stock} unit untuk ukuran {active.size}.
          </p>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        {waHref ? (
          <a
            data-testid="wa-order-link"
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className={`${BASE_CLASS} bg-brand-orange text-white hover:bg-brand-orange-dark w-full sm:w-auto`}
          >
            Pesan via WA
          </a>
        ) : (
          <span
            data-testid="wa-order-disabled"
            aria-disabled="true"
            className={`${BASE_CLASS} cursor-not-allowed bg-brand-sand text-brand-ink-soft/80 w-full sm:w-auto`}
          >
            Stok habis
          </span>
        )}

        <AddToCartButton
          product={{ slug, name, size: active.size, price, stock: active.stock }}
          qty={qty}
          className="w-full sm:w-auto"
        />
      </div>
    </div>
  );
}
