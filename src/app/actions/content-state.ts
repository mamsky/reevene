/**
 * Shared state for the banner and social-link forms.
 *
 * Kept outside the `"use server"` action modules, which may only export async
 * functions.
 */
export type ContentFieldKey =
  | "title"
  | "subtitle"
  | "imageKey"
  | "ctaLabel"
  | "ctaHref"
  | "platform"
  | "label"
  | "url"
  | "sortOrder";

export type ContentActionState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | {
      status: "error";
      message: string;
      fieldErrors?: Partial<Record<ContentFieldKey, string>>;
    };

export const IDLE_CONTENT_STATE: ContentActionState = { status: "idle" };
