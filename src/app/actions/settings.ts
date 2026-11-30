"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { siteSettings } from "@/lib/db/schema";
import { deleteMedia } from "@/lib/media";
import { requireAdmin } from "@/lib/session";
import { SITE_SETTINGS_FALLBACK } from "@/lib/settings";
import { processUpload, UploadError } from "@/lib/upload";
import { siteSettingsSchema } from "@/lib/validation/siteSettings";

import type { LogoActionState, SettingsActionState, SettingsFieldKey } from "./settings-state";

const FIELD_KEYS: SettingsFieldKey[] = [
  "brandName",
  "tagline",
  "logoKey",
  "waNumber",
  "waMessageTemplate",
  "addressLine",
  "mapsEmbedUrl",
  "email",
  "phoneDisplay",
  "openingHours",
  "seoTitle",
  "seoDescription",
];

function fieldErrorsFrom(
  issues: { path: PropertyKey[]; message: string }[],
): Partial<Record<SettingsFieldKey, string>> {
  const errors: Partial<Record<SettingsFieldKey, string>> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "");
    if (!FIELD_KEYS.includes(key as SettingsFieldKey)) continue;
    const typed = key as SettingsFieldKey;
    if (errors[typed]) continue;
    errors[typed] = issue.message;
  }
  return errors;
}

function revalidatePublicSurfaces(): void {
  revalidatePath("/");
  revalidatePath("/kontak");
  revalidatePath("/tentang");
  revalidatePath("/cara-pesan");
  revalidatePath("/produk");
  revalidatePath("/produk/[slug]", "page");
  revalidatePath("/keranjang");
  revalidatePath("/admin/pengaturan");
}

export async function updateSiteSettings(
  _previous: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  await requireAdmin();

  const before = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.id, "singleton"))
    .limit(1);

  const parsed = siteSettingsSchema.safeParse({
    brandName: formData.get("brandName") ?? "",
    tagline: formData.get("tagline") ?? "",
    logoKey: before[0]?.logoKey ?? "",
    waNumber: formData.get("waNumber") ?? "",
    waMessageTemplate: formData.get("waMessageTemplate") ?? "",
    addressLine: formData.get("addressLine") ?? "",
    mapsEmbedUrl: formData.get("mapsEmbedUrl") ?? "",
    email: formData.get("email") ?? "",
    phoneDisplay: formData.get("phoneDisplay") ?? "",
    openingHours: formData.get("openingHours") ?? "",
    seoTitle: formData.get("seoTitle") ?? "",
    seoDescription: formData.get("seoDescription") ?? "",
  });

  if (!parsed.success) {
    const fieldErrors = fieldErrorsFrom(parsed.error.issues);
    const firstKey = FIELD_KEYS.find((key) => fieldErrors[key]);
    return {
      status: "error",
      message: firstKey ? (fieldErrors[firstKey] ?? "") : "Pengaturan tidak valid.",
      fieldErrors,
    };
  }

  const values = {
    ...parsed.data,
    updatedAt: new Date(),
  };

  if (before.length === 0) {
    await db.insert(siteSettings).values({ id: "singleton", ...values });
  } else {
    await db.update(siteSettings).set(values).where(eq(siteSettings.id, "singleton"));
  }

  await recordAudit({
    action: "settings.update",
    entityType: "siteSettings",
    entityId: "singleton",
    before: before[0]
      ? {
          brandName: before[0].brandName,
          tagline: before[0].tagline,
          waNumber: before[0].waNumber,
          waMessageTemplate: before[0].waMessageTemplate,
          addressLine: before[0].addressLine,
          mapsEmbedUrl: before[0].mapsEmbedUrl,
          email: before[0].email,
          phoneDisplay: before[0].phoneDisplay,
          openingHours: before[0].openingHours,
          seoTitle: before[0].seoTitle,
          seoDescription: before[0].seoDescription,
        }
      : undefined,
    after: {
      brandName: parsed.data.brandName,
      tagline: parsed.data.tagline,
      waNumber: parsed.data.waNumber,
      waMessageTemplate: parsed.data.waMessageTemplate,
      addressLine: parsed.data.addressLine,
      mapsEmbedUrl: parsed.data.mapsEmbedUrl,
      email: parsed.data.email,
      phoneDisplay: parsed.data.phoneDisplay,
      openingHours: parsed.data.openingHours,
      seoTitle: parsed.data.seoTitle,
      seoDescription: parsed.data.seoDescription,
    },
  });

  revalidatePublicSurfaces();

  return { status: "success", message: "Pengaturan berhasil disimpan." };
}

/**
 * The previous logo file is deleted only after the new key is committed, so a
 * failed save can never leave siteSettings pointing at a missing file.
 */
export async function uploadLogo(
  _previous: LogoActionState,
  formData: FormData,
): Promise<LogoActionState> {
  await requireAdmin();

  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) {
    return { status: "error", message: "Pilih berkas logo terlebih dahulu." };
  }

  let key: string;
  try {
    const uploaded = await processUpload(file, { maxBytes: 2 * 1024 * 1024 });
    key = uploaded.keyLarge;
    if (uploaded.keySmall) await deleteMedia(uploaded.keySmall);
  } catch (error) {
    const message =
      error instanceof UploadError ? error.message : "Logo gagal diunggah. Coba berkas lain.";
    return { status: "error", message };
  }

  const before = await db
    .select({ logoKey: siteSettings.logoKey })
    .from(siteSettings)
    .where(eq(siteSettings.id, "singleton"))
    .limit(1);

  const previousKey = before[0]?.logoKey ?? null;

  if (before.length === 0) {
    await db.insert(siteSettings).values({
      id: "singleton",
      brandName: SITE_SETTINGS_FALLBACK.brandName,
      tagline: SITE_SETTINGS_FALLBACK.tagline,
      waNumber: SITE_SETTINGS_FALLBACK.waNumber,
      waMessageTemplate: SITE_SETTINGS_FALLBACK.waMessageTemplate,
      addressLine: SITE_SETTINGS_FALLBACK.addressLine,
      seoTitle: SITE_SETTINGS_FALLBACK.seoTitle,
      seoDescription: SITE_SETTINGS_FALLBACK.seoDescription,
      logoKey: key,
      updatedAt: new Date(),
    });
  } else {
    await db
      .update(siteSettings)
      .set({ logoKey: key, updatedAt: new Date() })
      .where(eq(siteSettings.id, "singleton"));
  }

  await recordAudit({
    action: "settings.logo.upload",
    entityType: "siteSettings",
    entityId: "singleton",
    before: { logoKey: previousKey },
    after: { logoKey: key },
  });

  if (previousKey && previousKey !== key) {
    await deleteMedia(previousKey);
  }

  revalidatePublicSurfaces();

  return { status: "success", message: "Logo berhasil diunggah.", logoKey: key };
}
