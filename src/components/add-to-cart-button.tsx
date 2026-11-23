"use client";

import { useEffect, useRef, useState } from "react";

import { useCart } from "@/components/cart-provider";
import { cartKey, type CartItem } from "@/lib/cart";

export type AddToCartButtonProps = {
  product: Omit<CartItem, "qty">;
  qty?: number;
  className?: string;
};

const BASE_CLASS =
  "inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition";

export function AddToCartButton({ product, qty = 1, className = "" }: AddToCartButtonProps) {
  const { add, items } = useCart();
  const [feedback, setFeedback] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const soldOut = product.stock === 0;
  const key = cartKey(product);
  const inCart = items.find((item) => cartKey(item) === key)?.qty ?? 0;
  const atCeiling = inCart >= product.stock;

  useEffect(
    () => () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    },
    [],
  );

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
        if (atCeiling) {
          setFeedback("Jumlah maksimum");
        } else {
          add(product, qty);
          setFeedback("Ditambahkan");
        }
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(() => setFeedback(null), 1500);
      }}
      className={`${BASE_CLASS} border-emerald-600 bg-white text-emerald-700 hover:bg-emerald-50 ${className}`}
    >
      {feedback ?? "Tambah ke keranjang"}
    </button>
  );
}
