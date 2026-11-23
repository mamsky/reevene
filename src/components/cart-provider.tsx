"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import {
  addItem,
  CART_STORAGE_KEY,
  cartCount,
  cartSubtotal,
  parseCart,
  removeItem,
  serializeCart,
  setQty,
  type CartItem,
} from "@/lib/cart";

export type CartContextValue = {
  items: CartItem[];
  count: number;
  subtotal: number;
  hydrated: boolean;
  add: (item: Omit<CartItem, "qty">, qty?: number) => void;
  updateQty: (slug: string, qty: number) => void;
  remove: (slug: string) => void;
  clear: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

const CART_EVENT = "reevene:cart";

const EMPTY: CartItem[] = [];

// useSyncExternalStore requires a referentially stable snapshot, so the parsed
// array is cached against the raw string it came from.
let cachedRaw: string | null = null;
let cachedItems: CartItem[] = EMPTY;

// Storage can be unavailable (disabled cookies, sandboxed WebView, quota). The
// cart degrades to in-memory rather than throwing during render, which would
// take down every public page because the provider sits in the layout.
function readRaw(): string | null {
  try {
    return window.localStorage.getItem(CART_STORAGE_KEY);
  } catch {
    return cachedRaw;
  }
}

function readSnapshot(): CartItem[] {
  if (typeof window === "undefined") {
    return EMPTY;
  }
  const raw = readRaw();
  if (raw === cachedRaw) {
    return cachedItems;
  }
  cachedRaw = raw;
  cachedItems = parseCart(raw);
  return cachedItems;
}

function readServerSnapshot(): CartItem[] {
  return EMPTY;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CART_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CART_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function writeCart(items: CartItem[]): void {
  const serialized = serializeCart(items);
  // Derive the cache key from the string we just wrote. Re-reading it would
  // race a concurrent write from another tab and pin the snapshot to a value
  // that no longer matches storage.
  cachedRaw = serialized;
  cachedItems = items;
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, serialized);
  } catch {
    // Keep the in-memory cart usable for this session.
  }
  window.dispatchEvent(new Event(CART_EVENT));
}

export function CartProvider({ children }: { children: ReactNode }) {
  const items = useSyncExternalStore(subscribe, readSnapshot, readServerSnapshot);
  // False on the server and during hydration, true afterwards — lets the cart
  // page show a skeleton instead of flashing its empty state.
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);

  const mutate = useCallback((next: (current: CartItem[]) => CartItem[]) => {
    writeCart(next(readSnapshot()));
  }, []);

  const add = useCallback(
    (item: Omit<CartItem, "qty">, qty = 1) => {
      mutate((current) => addItem(current, item, qty));
    },
    [mutate],
  );

  const updateQty = useCallback(
    (slug: string, qty: number) => {
      mutate((current) => setQty(current, slug, qty));
    },
    [mutate],
  );

  const remove = useCallback(
    (slug: string) => {
      mutate((current) => removeItem(current, slug));
    },
    [mutate],
  );

  const clear = useCallback(() => {
    writeCart(EMPTY);
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      count: cartCount(items),
      subtotal: cartSubtotal(items),
      hydrated,
      add,
      updateQty,
      remove,
      clear,
    }),
    [items, hydrated, add, updateQty, remove, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart harus dipakai di dalam CartProvider.");
  }
  return context;
}
