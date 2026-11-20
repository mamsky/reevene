/**
 * Shared state shape for the category forms.
 *
 * This lives outside `categories.ts` on purpose: a `"use server"` module may
 * only export async functions, so the idle constant cannot be defined there.
 */
export type CategoryActionState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | {
      status: "error";
      message: string;
      code?: "SLUG_TAKEN" | "CATEGORY_IN_USE" | "LAST_CATEGORY" | "NOT_FOUND";
      productCount?: number;
    };

export const IDLE_CATEGORY_STATE: CategoryActionState = { status: "idle" };
