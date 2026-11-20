/**
 * Shared state for the order-step forms.
 *
 * Kept outside the `"use server"` action module, which may only export async
 * functions.
 */
export const MAX_ORDER_STEPS = 12;

export type OrderStepFieldKey = "title" | "description" | "sortOrder" | "isActive";

export type OrderStepActionState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | {
      status: "error";
      message: string;
      fieldErrors?: Partial<Record<OrderStepFieldKey, string>>;
    };

export const IDLE_ORDER_STEP_STATE: OrderStepActionState = { status: "idle" };
