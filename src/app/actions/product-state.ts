/**
 * Shared state shapes and pure helpers for the product screens.
 *
 * This lives outside `products.ts` on purpose: a `"use server"` module may only
 * export async functions, so types, constants and sync helpers cannot live there.
 */
import { slugify } from "@/lib/slug";
import type { DiscountType } from "@/lib/discount";

export const MAX_PRODUCT_IMAGES = 8;

export const PRODUCT_PAGE_SIZE = 20;

export type ProductFieldKey =
  | "name"
  | "slug"
  | "description"
  | "price"
  | "discountType"
  | "discountValue"
  | "stock"
  | "categoryId"
  | "sortOrder"
  | "images";

export type ProductFieldErrors = Partial<Record<ProductFieldKey, string>>;

export type ProductActionState =
  | { status: "idle" }
  | { status: "success"; message: string; productId?: string }
  | {
      status: "error";
      message: string;
      fieldErrors?: ProductFieldErrors;
      code?:
        | "INVALID_INPUT"
        | "SLUG_TAKEN"
        | "NOT_FOUND"
        | "TOO_MANY_IMAGES"
        | "UPLOAD_FAILED";
    };

export const IDLE_PRODUCT_STATE: ProductActionState = { status: "idle" };

export type GalleryActionState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | { status: "error"; message: string };

export const IDLE_GALLERY_STATE: GalleryActionState = { status: "idle" };

export const PRODUCT_STATUS_FILTERS = ["aktif", "nonaktif", "habis"] as const;
export type ProductStatusFilter = (typeof PRODUCT_STATUS_FILTERS)[number];

export const PRODUCT_SORT_KEYS = ["nama", "harga", "stok", "diperbarui"] as const;
export type ProductSortKey = (typeof PRODUCT_SORT_KEYS)[number];

export function parseStatusFilter(raw: string | undefined): ProductStatusFilter | undefined {
  if (!raw) return undefined;
  return PRODUCT_STATUS_FILTERS.find((value) => value === raw);
}

export function parseSortKey(raw: string | undefined): ProductSortKey {
  return PRODUCT_SORT_KEYS.find((value) => value === raw) ?? "diperbarui";
}

export function suggestSlug(name: string): string {
  return slugify(name);
}

export type ProductListRow = {
  id: string;
  name: string;
  slug: string;
  price: number;
  discountType: DiscountType;
  discountValue: number;
  stock: number;
  isActive: boolean;
  isFeatured: boolean;
  categoryName: string | null;
  primaryKey: string | null;
  updatedAt: Date;
};

export type ProductListResult = {
  rows: ProductListRow[];
  total: number;
  page: number;
  pageCount: number;
};

export type EditableProductImage = {
  id: string;
  storageKey: string;
  alt: string;
  sortOrder: number;
  isPrimary: boolean;
};

/**
 * No success variant: a successful delete, restore or purge redirects, which
 * throws before the action can return, so only the error path ever reaches the
 * form.
 */
export type TrashActionState =
  | { status: "idle" }
  | {
      status: "error";
      message: string;
      code?: "NOT_FOUND" | "NOT_TRASHED" | "NAME_MISMATCH";
    };

export const IDLE_TRASH_STATE: TrashActionState = { status: "idle" };

export type TrashedProductRow = {
  id: string;
  name: string;
  slug: string;
  price: number;
  stock: number;
  deletedAt: Date;
  imageCount: number;
};

export type TrashListResult = {
  rows: TrashedProductRow[];
  total: number;
};
