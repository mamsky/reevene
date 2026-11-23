"use client";

import { useMemo, useState } from "react";

import { AddToCartButton } from "@/components/add-to-cart-button";
import { formatRupiah } from "@/lib/format";
import { buildWhatsAppLink } from "@/lib/whatsapp";

export type SizeOption = { size: string; stock: number };

export type ProductPurchaseProps = {
  slug: string;
  name: string;
  price: number;
  sizes: SizeOption[];
  /** Used when the product has no variant rows, so the aggregate stock applies. */
  fallbackStock: number;
  appUrl: string;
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
  appUrl,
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
    : buildWhatsAppLink({
        waNumber,
        template: waMessageTemplate,
        brand: brandName,
        product: name,
        price: formatRupiah(price),
        url: `${appUrl}/produk/${slug}`,
        stock: String(active.stock),
        size: active.size,
        qty: String(qty),
      });

  return (
    <div className={`space-y-5 ${className}`}>
      {sizes.length > 0 ? (
        <div data-testid="size-availability">
          <p className="mb-2 text-sm font-medium text-neutral-700">Pilih ukuran</p>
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
                        ? "border-neutral-900 bg-neutral-900 text-white"
                        : isOut
                          ? "cursor-not-allowed border-neutral-200 bg-neutral-100 text-neutral-400"
                          : "border-neutral-300 bg-white text-neutral-800 hover:border-neutral-900"
                    }`}
                  >
                    <span className="font-semibold">{item.size}</span>
                    <span
                      data-testid={`size-stock-${item.size}`}
                      className={`text-xs ${isActive ? "text-neutral-300" : isOut ? "text-neutral-400" : "text-neutral-500"}`}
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
          <label htmlFor="product-qty" className="mb-2 block text-sm font-medium text-neutral-700">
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
            className="w-28 rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
          />
          <p data-testid="product-qty-hint" className="mt-1 text-xs text-neutral-500">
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
            className={`${BASE_CLASS} bg-emerald-600 text-white hover:bg-emerald-700 w-full sm:w-auto`}
          >
            Pesan via WA
          </a>
        ) : (
          <span
            data-testid="wa-order-disabled"
            aria-disabled="true"
            className={`${BASE_CLASS} cursor-not-allowed bg-neutral-200 text-neutral-500 w-full sm:w-auto`}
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
