export type MediaActionState =
  | { status: "idle" }
  | { status: "deleted"; key: string }
  | {
      status: "error";
      message: string;
      code?: "INVALID_KEY" | "IN_USE";
    };

export const IDLE_MEDIA_STATE: MediaActionState = { status: "idle" };
