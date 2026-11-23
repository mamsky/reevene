"use client";

import Link from "next/link";

import { useCart } from "@/components/cart-provider";

export function CartLink() {
  const { count } = useCart();
  const label = count > 0 ? `Keranjang, ${count} item` : "Keranjang";

  return (
    <Link
      href="/keranjang"
      aria-label={label}
      data-testid="cart-link"
      className="relative flex h-10 items-center gap-1.5 rounded-full border border-neutral-300 px-3 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
    >
      <span aria-hidden="true">Keranjang</span>
      {count > 0 ? (
        <span
          data-testid="cart-count"
          className="min-w-5 rounded-full bg-emerald-600 px-1.5 text-center text-xs font-semibold leading-5 text-white tabular-nums"
        >
          {count}
        </span>
      ) : null}
    </Link>
  );
}
