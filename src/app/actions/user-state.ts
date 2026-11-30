export type CreateUserActionState =
  | { status: "idle" }
  | { status: "success"; message: string; email: string }
  | {
      status: "error";
      message: string;
      code?: "EMAIL_TAKEN" | "INVALID" | "FAILED";
    };

export const IDLE_CREATE_USER_STATE: CreateUserActionState = { status: "idle" };

export type UserRowActionState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | { status: "error"; message: string };

export const IDLE_USER_ROW_STATE: UserRowActionState = { status: "idle" };
