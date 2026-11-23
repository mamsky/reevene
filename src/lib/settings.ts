import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { siteSettings, type SiteSettings } from "@/lib/db/schema";

export const PLACEHOLDER_WA_NUMBER = "628000000000";

export const SITE_SETTINGS_FALLBACK: SiteSettings = {
  id: "singleton",
  brandName: "Reevene",
  tagline: "",
  logoKey: null,
  waNumber: PLACEHOLDER_WA_NUMBER,
  waMessageTemplate: "Halo {brand}, saya mau pesan:\n\n*{product}*\nUkuran: {size}\nJumlah: {qty}\nHarga: {price}",
  addressLine: "",
  mapsEmbedUrl: null,
  email: null,
  phoneDisplay: null,
  seoTitle: "Reevene",
  seoDescription: "",
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

/**
 * Reads the `siteSettings` singleton. Falls back to seed-shaped defaults when
 * the row is missing, so a fresh database still renders a usable layout
 * instead of a 500.
 */
export async function getSiteSettings(): Promise<SiteSettings> {
  const rows = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.id, "singleton"))
    .limit(1);

  return rows[0] ?? SITE_SETTINGS_FALLBACK;
}
