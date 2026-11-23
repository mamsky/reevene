"use client";

import { useEffect, useRef } from "react";

import { formatRupiah } from "@/lib/format";
import type { SizeOption } from "@/lib/size-options";

export type SizePickerDialogProps = {
  open: boolean;
  productName: string;
  price: number;
  options: SizeOption[];
  /** How many of each size are already in the cart, keyed by size name. */
  inCartBySize: Record<string, number>;
  onPick: (size: string) => void;
  onClose: () => void;
};

/**
 * Size chooser shown before a card add-to-cart is accepted.
 *
 * The `<dialog>` element is always rendered (not conditionally) so the size
 * list exists in the server-rendered markup and can be asserted without a
 * browser. Native `<dialog>` is `display: none` until `showModal()`, so a
 * closed dialog costs no layout and traps focus for free when opened.
 */
export function SizePickerDialog({
  open,
  productName,
  price,
  options,
  inCartBySize,
  onPick,
  onClose,
}: SizePickerDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (open && !node.open) {
      node.showModal();
    }
    if (!open && node.open) {
      node.close();
    }
  }, [open]);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const handleCancel = (event: Event) => {
      event.preventDefault();
      onClose();
    };
    node.addEventListener("cancel", handleCancel);
    return () => node.removeEventListener("cancel", handleCancel);
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      data-testid="size-picker"
      aria-label={`Pilih ukuran untuk ${productName}`}
      className="m-auto w-[calc(100vw-2rem)] max-w-sm rounded-xl border border-neutral-200 bg-white p-0 shadow-xl backdrop:bg-neutral-900/40"
    >
      <div className="flex items-start justify-between gap-3 border-b border-neutral-200 px-5 py-3">
        <div>
          <h2 className="text-base font-semibold text-neutral-900">Pilih ukuran</h2>
          <p data-testid="size-picker-product" className="mt-0.5 text-xs text-neutral-500">
            {productName} · {formatRupiah(price)}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          data-testid="size-picker-close"
          className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
        >
          <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8}>
            <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="px-5 py-4">
        <p className="mb-3 text-xs text-neutral-600">Pilih ukuran sebelum menambahkan ke keranjang.</p>
        <ul data-testid="size-picker-options" className="space-y-2">
          {options.map((option) => {
            const inCart = inCartBySize[option.size] ?? 0;
            const atCeiling = inCart >= option.stock;
            const unavailable = option.stock === 0 || atCeiling;

            return (
              <li key={option.size}>
                <button
                  type="button"
                  data-testid={`size-choice-${option.size}`}
                  aria-disabled={unavailable}
                  disabled={unavailable}
                  onClick={() => onPick(option.size)}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm font-medium transition ${
                    unavailable
                      ? "cursor-not-allowed border-neutral-200 bg-neutral-100 text-neutral-500"
                      : "border-neutral-300 bg-white text-neutral-800 hover:border-emerald-600 hover:bg-emerald-50"
                  }`}
                >
                  <span>{option.size}</span>
                  <span
                    data-testid={`size-choice-stock-${option.size}`}
                    className="text-xs font-normal tabular-nums"
                  >
                    {option.stock === 0
                      ? "Habis"
                      : atCeiling
                        ? "Maksimum"
                        : `${option.stock - inCart} unit`}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </dialog>
  );
}
