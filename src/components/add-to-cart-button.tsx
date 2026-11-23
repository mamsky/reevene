"use client";

import { useState } from "react";

import { useCart } from "@/components/cart-provider";
import type { CartItem } from "@/lib/cart";

export type AddToCartButtonProps = {
  product: Omit<CartItem, "qty">;
  className?: string;
};

const BASE_CLASS =
  "inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition";

export function AddToCartButton({ product, className = "" }: AddToCartButtonProps) {
  const { add } = useCart();
  const [added, setAdded] = useState(false);
  const soldOut = product.stock === 0;

  if (soldOut) {
    return (
      <span
        data-testid="add-to-cart-disabled"
        aria-disabled="true"
        className={`${BASE_CLASS} cursor-not-allowed border-neutral-200 bg-neutral-100 text-neutral-500 ${className}`}
      >
        Stok habis
      </span>
    );
  }

  return (
    <button
      type="button"
      data-testid="add-to-cart"
      onClick={() => {
        add(product);
        setAdded(true);
        window.setTimeout(() => setAdded(false), 1500);
      }}
      className={`${BASE_CLASS} border-emerald-600 bg-white text-emerald-700 hover:bg-emerald-50 ${className}`}
    >
      {added ? "Ditambahkan" : "Tambah ke keranjang"}
    </button>
  );
}
