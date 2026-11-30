"use client";

import { useState } from "react";

import { useCart } from "@/components/cart-provider";
import { SizePickerDialog } from "@/components/size-picker-dialog";
import { useToast } from "@/components/toast";
import { cartKey } from "@/lib/cart";
import { resolveSizeOptions, type SizeOption } from "@/lib/size-options";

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
  const { add, items } = useCart();
  const toast = useToast();
  const [pickerOpen, setPickerOpen] = useState(false);

  const options = resolveSizeOptions(sizes, fallbackStock);
  const totalStock = options.reduce((sum, item) => sum + item.stock, 0);
  const soldOut = totalStock === 0;
  // With one real variant there is nothing to choose, so the button adds
  // straight away; two or more sizes open the picker first.
  const hasChoice = sizes.length > 1;

  const inCartBySize: Record<string, number> = {};
  for (const option of options) {
    const match = items.find((item) => cartKey(item) === cartKey({ slug, size: option.size }));
    inCartBySize[option.size] = match?.qty ?? 0;
  }

  const atCeiling = options.every((option) => (inCartBySize[option.size] ?? 0) >= option.stock);

  if (soldOut) {
    return (
      <span
        data-testid="add-to-cart-disabled"
        aria-disabled="true"
        className={`inline-flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-lg border border-neutral-200 bg-neutral-100 px-4 py-2 text-sm font-semibold text-neutral-500 ${className}`}
      >
        Stok habis
      </span>
    );
  }

  const onlyOption = options[0] ?? { size: "All size", stock: 0 };

  return (
    <>
      <button
        type="button"
        data-testid={hasChoice ? "add-to-cart-open-picker" : "add-to-cart"}
        aria-disabled={atCeiling}
        onClick={() => {
          if (atCeiling) return;
          if (hasChoice) {
            setPickerOpen(true);
            return;
          }
          add({ slug, name, size: onlyOption.size, price, stock: onlyOption.stock });
          toast.success(`${name} masuk ke keranjang.`);
        }}
        className={`inline-flex w-full items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition ${
          atCeiling
            ? "cursor-not-allowed border-neutral-200 bg-neutral-100 text-neutral-500"
            : "border-emerald-600 bg-white text-emerald-700 hover:bg-emerald-50"
        } ${className}`}
      >
        {atCeiling ? "Jumlah maksimum" : "Tambah ke keranjang"}
      </button>

      <SizePickerDialog
        open={pickerOpen}
        productName={name}
        price={price}
        options={options}
        inCartBySize={inCartBySize}
        onPick={(size) => {
          const chosen = options.find((option) => option.size === size);
          if (!chosen) return;
          add({ slug, name, size: chosen.size, price, stock: chosen.stock });
          toast.success(`${name} (${chosen.size}) masuk ke keranjang.`);
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </>
  );
}
