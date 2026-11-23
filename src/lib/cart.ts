export const CART_STORAGE_KEY = "reevene.cart.v1";

export type CartItem = {
  slug: string;
  name: string;
  price: number;
  stock: number;
  qty: number;
};

/** Upper bounds keep a crafted payload from overflowing into Infinity/NaN. */
const MAX_PRICE = 1_000_000_000;
const MAX_STOCK = 1_000_000;
const MAX_LINES = 100;

/** Stock is the hard ceiling: a cart line can never exceed what the admin has. */
export function clampQty(qty: number, stock: number): number {
  if (!Number.isFinite(qty)) {
    return 0;
  }

  if (!Number.isSafeInteger(stock) || stock <= 0) {
    return 0;
  }

  const whole = Math.floor(qty);

  if (whole < 1) {
    return 0;
  }

  return Math.min(whole, stock);
}

export function addItem(items: CartItem[], item: Omit<CartItem, "qty">, qty = 1): CartItem[] {
  if (!Number.isFinite(qty) || qty < 1) {
    return items;
  }

  const existing = items.find((entry) => entry.slug === item.slug);
  const nextQty = clampQty((existing?.qty ?? 0) + qty, item.stock);

  if (nextQty === 0) {
    return items.filter((entry) => entry.slug !== item.slug);
  }

  const merged: CartItem = { ...item, qty: nextQty };

  if (!existing) {
    return [...items, merged];
  }

  return items.map((entry) => (entry.slug === item.slug ? merged : entry));
}

export function setQty(items: CartItem[], slug: string, qty: number): CartItem[] {
  const existing = items.find((entry) => entry.slug === slug);

  if (!existing) {
    return items;
  }

  const nextQty = clampQty(qty, existing.stock);

  if (nextQty === 0) {
    return items.filter((entry) => entry.slug !== slug);
  }

  return items.map((entry) => (entry.slug === slug ? { ...entry, qty: nextQty } : entry));
}

export function removeItem(items: CartItem[], slug: string): CartItem[] {
  return items.filter((entry) => entry.slug !== slug);
}

export function cartCount(items: CartItem[]): number {
  return items.reduce((total, entry) => total + entry.qty, 0);
}

export function cartSubtotal(items: CartItem[]): number {
  return items.reduce((total, entry) => total + entry.price * entry.qty, 0);
}

export function serializeCart(items: CartItem[]): string {
  return JSON.stringify(items);
}

/**
 * Storage is user-writable, so every field is re-validated and the quantity is
 * re-clamped against the stored stock before the payload reaches the UI.
 */
export function parseCart(raw: string | null): CartItem[] {
  if (!raw) {
    return [];
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) {
    return [];
  }

  const items: CartItem[] = [];
  const seen = new Set<string>();

  for (const entry of parsed) {
    if (typeof entry !== "object" || entry === null) {
      continue;
    }

    const row = entry as Record<string, unknown>;
    const slug = typeof row.slug === "string" ? row.slug.trim() : "";
    const name = typeof row.name === "string" ? row.name.trim() : "";
    const price = typeof row.price === "number" ? row.price : Number.NaN;
    const stock = typeof row.stock === "number" ? row.stock : Number.NaN;
    const qty = typeof row.qty === "number" ? row.qty : Number.NaN;

    if (!slug || !name || /\s/.test(slug)) {
      continue;
    }

    if (!Number.isSafeInteger(price) || price < 0 || price > MAX_PRICE) {
      continue;
    }

    if (!Number.isSafeInteger(stock) || stock < 0 || stock > MAX_STOCK) {
      continue;
    }

    const safeQty = clampQty(qty, stock);

    if (safeQty === 0) {
      continue;
    }

    if (items.length >= MAX_LINES || seen.has(slug)) {
      continue;
    }

    seen.add(slug);
    items.push({ slug, name, price, stock, qty: safeQty });
  }

  return items;
}
