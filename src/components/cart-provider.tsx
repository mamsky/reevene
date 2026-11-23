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

function readSnapshot(): CartItem[] {
  if (typeof window === "undefined") {
    return EMPTY;
  }
  const raw = window.localStorage.getItem(CART_STORAGE_KEY);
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
  window.localStorage.setItem(CART_STORAGE_KEY, serializeCart(items));
  cachedRaw = window.localStorage.getItem(CART_STORAGE_KEY);
  cachedItems = items;
  window.dispatchEvent(new Event(CART_EVENT));
}

export function CartProvider({ children }: { children: ReactNode }) {
  const items = useSyncExternalStore(subscribe, readSnapshot, readServerSnapshot);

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
      add,
      updateQty,
      remove,
      clear,
    }),
    [items, add, updateQty, remove, clear],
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
