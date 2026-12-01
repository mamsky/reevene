/**
 * Pure discount math shared by the admin form, the product cards and the
 * public product page.
 *
 * Kept dependency-free on purpose: the same rules must hold in a server
 * component, a client component and a unit test, and `formatRupiah` throws on
 * negative values — so every helper here clamps its result into
 * `[0, price]` instead of trusting the stored numbers.
 */
import { formatRupiah } from "@/lib/format";

export const DISCOUNT_TYPES = ["none", "percent", "amount"] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

/** Upper bound for a percentage discount: 100% off means the item is free. */
export const MAX_DISCOUNT_PERCENT = 100;

export type DiscountFields = {
  price: number;
  discountType: DiscountType;
  discountValue: number;
};

export function isDiscountType(value: unknown): value is DiscountType {
  return (
    typeof value === "string" &&
    (DISCOUNT_TYPES as readonly string[]).includes(value)
  );
}

/**
 * Normalises anything that reached us from the DB or a form into a pair we can
 * do arithmetic on: an unknown type becomes `none`, and a fractional or
 * negative value becomes 0.
 */
export function normalizeDiscount(
  type: string | null | undefined,
  value: number | null | undefined,
): { discountType: DiscountType; discountValue: number } {
  const discountType = isDiscountType(type) ? type : "none";
  const raw = typeof value === "number" && Number.isFinite(value) ? value : 0;
  const discountValue = Math.max(0, Math.trunc(raw));
  return {
    discountType,
    discountValue: discountType === "none" ? 0 : discountValue,
  };
}

export function hasDiscount(fields: {
  discountType: DiscountType;
  discountValue: number;
}): boolean {
  return fields.discountType !== "none" && fields.discountValue > 0;
}

/**
 * Rupiah taken off the price, never more than the price itself. A percentage is
 * floored so the customer never pays a fraction of a Rupiah, and the result is
 * clamped so a stale `amount` larger than a later-edited price cannot produce a
 * negative price (which would make `formatRupiah` throw).
 */
export function discountAmount(fields: DiscountFields): number {
  const { price, discountType, discountValue } = fields;
  if (!Number.isFinite(price) || price <= 0) return 0;
  if (discountType === "none" || !Number.isFinite(discountValue) || discountValue <= 0) {
    return 0;
  }
  const raw =
    discountType === "percent"
      ? Math.floor((price * Math.min(discountValue, MAX_DISCOUNT_PERCENT)) / 100)
      : Math.floor(discountValue);
  return Math.max(0, Math.min(raw, Math.floor(price)));
}

/** The price the customer actually pays. */
export function effectivePrice(fields: DiscountFields): number {
  const price = Number.isFinite(fields.price) ? Math.max(0, Math.floor(fields.price)) : 0;
  return price - discountAmount({ ...fields, price });
}

/** Human label for the badge, e.g. `"20%"` or `"Rp 20.000"`. */
export function discountLabel(fields: {
  price: number;
  discountType: DiscountType;
  discountValue: number;
}): string | null {
  if (!hasDiscount(fields)) return null;
  return fields.discountType === "percent"
    ? `${fields.discountValue}%`
    : formatRupiah(Math.min(fields.discountValue, Math.max(0, fields.price)));
}

/**
 * Cross-field validation for the admin form. Returns an Indonesian error
 * message, or `null` when the pair is usable.
 *
 * The value field is checked against the *current* price so an "amount"
 * discount can never exceed what the product costs.
 */
export function validateDiscountInput(fields: {
  price: number;
  discountType: DiscountType;
  discountValue: number;
}): string | null {
  const { price, discountType, discountValue } = fields;
  if (discountType === "none") return null;
  if (!Number.isFinite(discountValue) || !Number.isInteger(discountValue)) {
    return "Nilai diskon harus bilangan bulat";
  }
  if (discountValue < 1) {
    return discountType === "percent"
      ? "Diskon persen minimal 1%"
      : "Diskon nominal minimal Rp 1";
  }
  if (discountType === "percent") {
    return discountValue > MAX_DISCOUNT_PERCENT
      ? `Diskon persen maksimal ${MAX_DISCOUNT_PERCENT}%`
      : null;
  }
  if (!Number.isFinite(price) || price <= 0) {
    return "Isi harga produk sebelum memberi diskon nominal";
  }
  return discountValue > price
    ? "Diskon nominal tidak boleh melebihi harga produk"
    : null;
}
