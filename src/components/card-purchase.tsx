"use client";

import { useMemo, useState } from "react";

import { AddToCartButton } from "@/components/add-to-cart-button";

export type SizeOption = { size: string; stock: number };

export type CardPurchaseProps = {
  slug: string;
  name: string;
  price: number;
  sizes: SizeOption[];
  /** Used when the product has no variant rows, so the aggregate stock applies. */
  fallbackStock: number;
  className?: string;
};

export function CardPurchase({
  slug,
  name,
  price,
  sizes,
  fallbackStock,
  className = "",
}: CardPurchaseProps) {
  const options = useMemo<SizeOption[]>(
    () => (sizes.length > 0 ? sizes : [{ size: "All size", stock: fallbackStock }]),
    [sizes, fallbackStock],
  );

  const [selected, setSelected] = useState(() => options.find((item) => item.stock > 0)?.size ?? options[0]?.size ?? "All size");

  const active = options.find((item) => item.size === selected) ?? options[0] ?? { size: "All size", stock: 0 };

  return (
    <div className={`space-y-1.5 ${className}`}>
      {sizes.length > 0 ? (
        <label className="block">
          <span className="sr-only">Ukuran</span>
          <select
            data-testid="card-size-select"
            value={active.size}
            onChange={(event) => setSelected(event.target.value)}
            className="w-full rounded-md border border-neutral-300 bg-white px-2 py-1 text-xs text-neutral-700 focus:border-neutral-900 focus:outline-none"
          >
            {options.map((item) => (
              <option key={item.size} value={item.size} disabled={item.stock === 0}>
                {item.size} · {item.stock === 0 ? "habis" : `${item.stock} unit`}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <AddToCartButton
        product={{ slug, name, size: active.size, price, stock: active.stock }}
        className="w-full"
      />
    </div>
  );
}
