/**
 * Shared state for the settings forms.
 *
 * Kept outside `settings.ts` because a `"use server"` module may only export
 * async functions, so these constants cannot live there.
 */
export type SettingsFieldKey =
  | "brandName"
  | "tagline"
  | "logoKey"
  | "waNumber"
  | "waMessageTemplate"
  | "addressLine"
  | "mapsEmbedUrl"
  | "email"
  | "phoneDisplay"
  | "openingHours"
  | "seoTitle"
  | "seoDescription";

export type SettingsActionState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | {
      status: "error";
      message: string;
      fieldErrors?: Partial<Record<SettingsFieldKey, string>>;
    };

export const IDLE_SETTINGS_STATE: SettingsActionState = { status: "idle" };

export type LogoActionState =
  | { status: "idle" }
  | { status: "success"; message: string; logoKey: string }
  | { status: "error"; message: string };

export const IDLE_LOGO_STATE: LogoActionState = { status: "idle" };

const WA_SAMPLE_ITEMS = "1. Kaos Katun Hitam\n   Ukuran: M\n   2 x Rp 125.000";

/** Fill the template with sample values so the admin sees the real shape. */
export function renderWaPreview(template: string, brandName: string): string {
  return template
    .replaceAll("{brand}", brandName.trim() || "Reevene")
    .replaceAll("{items}", WA_SAMPLE_ITEMS)
    .replaceAll("{subtotal}", "Rp 250.000")
    .replace(/\{[a-zA-Z0-9_-]*\}/g, "");
}
