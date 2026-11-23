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

export const WA_PLACEHOLDERS = [
  "{brand}",
  "{product}",
  "{size}",
  "{qty}",
  "{price}",
  "{url}",
  "{stock}",
] as const;

export const WA_SAMPLE_VALUES: Record<(typeof WA_PLACEHOLDERS)[number], string> = {
  "{brand}": "Reevene",
  "{product}": "Kaos Katun Hitam",
  "{size}": "M",
  "{qty}": "2",
  "{price}": "Rp 125.000",
  "{url}": "https://contoh.toko/produk/kaos-katun-hitam",
  "{stock}": "24",
};

/** Substitutes the known placeholders and leaves unknown braces untouched. */
export function renderWaPreview(template: string, brandName: string): string {
  let out = template.replaceAll("{brand}", brandName.trim() || WA_SAMPLE_VALUES["{brand}"]);
  for (const token of WA_PLACEHOLDERS) {
    if (token === "{brand}") continue;
    out = out.replaceAll(token, WA_SAMPLE_VALUES[token]);
  }
  return out;
}
