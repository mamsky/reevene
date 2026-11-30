import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { siteSettings, type SiteSettings } from "@/lib/db/schema";
import { DEFAULT_MESSAGE_TEMPLATE } from "@/lib/whatsapp";

export const PLACEHOLDER_WA_NUMBER = "628000000000";

export const SITE_SETTINGS_FALLBACK: SiteSettings = {
  id: "singleton",
  brandName: "Reevene",
  tagline: "",
  logoKey: null,
  waNumber: PLACEHOLDER_WA_NUMBER,
  waMessageTemplate: DEFAULT_MESSAGE_TEMPLATE,
  addressLine: "",
  mapsEmbedUrl: null,
  email: null,
  phoneDisplay: null,
  openingHours: null,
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
