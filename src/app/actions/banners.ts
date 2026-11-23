"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { banners } from "@/lib/db/schema";
import { deleteMedia } from "@/lib/media";
import { requireAdmin } from "@/lib/session";
import { processUpload, UploadError } from "@/lib/upload";
import { bannerSchema } from "@/lib/validation/banner";
import { readId, idListSchema } from "@/lib/validation/shared";

import type { ContentActionState, ContentFieldKey } from "./content-state";

const FIELD_KEYS: ContentFieldKey[] = [
  "title",
  "subtitle",
  "imageKey",
  "ctaLabel",
  "ctaHref",
  "sortOrder",
];

function fieldErrorsFrom(
  issues: { path: PropertyKey[]; message: string }[],
): Partial<Record<ContentFieldKey, string>> {
  const errors: Partial<Record<ContentFieldKey, string>> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "");
    if (!FIELD_KEYS.includes(key as ContentFieldKey)) continue;
    const typed = key as ContentFieldKey;
    if (errors[typed]) continue;
    errors[typed] = issue.message;
  }
  return errors;
}

function revalidateBannerSurfaces(): void {
  revalidatePath("/");
  revalidatePath("/admin/banner");
}

function readBannerForm(formData: FormData) {
  return bannerSchema.safeParse({
    title: formData.get("title") ?? "",
    subtitle: formData.get("subtitle") ?? "",
    imageKey: formData.get("imageKey") ?? "",
    ctaLabel: formData.get("ctaLabel") ?? "",
    ctaHref: formData.get("ctaHref") ?? "",
    isActive: formData.get("isActive") ?? false,
    sortOrder: Number(formData.get("sortOrder") ?? 0),
  });
}

export async function createBanner(
  _previous: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  await requireAdmin();

  const parsed = readBannerForm(formData);
  if (!parsed.success) {
    const fieldErrors = fieldErrorsFrom(parsed.error.issues);
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Data banner tidak valid.",
      fieldErrors,
    };
  }

  let imageKey = parsed.data.imageKey;
  let uploadedKey: string | null = null;
  let uploadedSmall: string | null = null;

  const file = formData.get("image");
  if (file instanceof File && file.size > 0) {
    try {
      const uploaded = await processUpload(file);
      imageKey = uploaded.keyLarge;
      uploadedKey = uploaded.keyLarge;
      uploadedSmall = uploaded.keySmall;
    } catch (error) {
      const message =
        error instanceof UploadError ? error.message : "Gambar banner gagal diunggah.";
      return { status: "error", message, fieldErrors: { imageKey: message } };
    }
  }

  const id = crypto.randomUUID();

  try {
    await db.insert(banners).values({
      id,
      title: parsed.data.title,
      subtitle: parsed.data.subtitle,
      imageKey,
      ctaLabel: parsed.data.ctaLabel,
      ctaHref: parsed.data.ctaHref,
      isActive: parsed.data.isActive,
      sortOrder: parsed.data.sortOrder,
    });
  } catch (error) {
    if (uploadedKey) await deleteMedia(uploadedKey);
    if (uploadedSmall) await deleteMedia(uploadedSmall);
    throw error;
  }

  await recordAudit({
    action: "banner.create",
    entityType: "banner",
    entityId: id,
    after: {
      title: parsed.data.title,
      subtitle: parsed.data.subtitle,
      imageKey,
      ctaLabel: parsed.data.ctaLabel,
      ctaHref: parsed.data.ctaHref,
      isActive: parsed.data.isActive,
      sortOrder: parsed.data.sortOrder,
    },
  });

  revalidateBannerSurfaces();

  return { status: "success", message: `Banner "${parsed.data.title}" berhasil dibuat.` };
}

export async function updateBanner(
  _previous: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  await requireAdmin();

  const id = readId(formData.get("id"));
  if (id === null) {
    return { status: "error", message: "Banner tidak ditemukan." };
  }
  const parsed = readBannerForm(formData);
  if (!parsed.success) {
    const fieldErrors = fieldErrorsFrom(parsed.error.issues);
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Data banner tidak valid.",
      fieldErrors,
    };
  }

  const [before] = await db.select().from(banners).where(eq(banners.id, id)).limit(1);
  if (!before) {
    return { status: "error", message: "Banner tidak ditemukan." };
  }

  let imageKey = parsed.data.imageKey;
  let uploadedKey: string | null = null;
  let uploadedSmall: string | null = null;

  const file = formData.get("image");
  if (file instanceof File && file.size > 0) {
    try {
      const uploaded = await processUpload(file);
      imageKey = uploaded.keyLarge;
      uploadedKey = uploaded.keyLarge;
      uploadedSmall = uploaded.keySmall;
    } catch (error) {
      const message =
        error instanceof UploadError ? error.message : "Gambar banner gagal diunggah.";
      return { status: "error", message, fieldErrors: { imageKey: message } };
    }
  }

  try {
    await db
      .update(banners)
      .set({
        title: parsed.data.title,
        subtitle: parsed.data.subtitle,
        imageKey,
        ctaLabel: parsed.data.ctaLabel,
        ctaHref: parsed.data.ctaHref,
        isActive: parsed.data.isActive,
        sortOrder: parsed.data.sortOrder,
        updatedAt: new Date(),
      })
      .where(eq(banners.id, id));
  } catch (error) {
    if (uploadedKey) await deleteMedia(uploadedKey);
    if (uploadedSmall) await deleteMedia(uploadedSmall);
    throw error;
  }

  if (uploadedKey && before.imageKey && before.imageKey !== uploadedKey) {
    await deleteMedia(before.imageKey);
    await deleteMedia(before.imageKey.replace(/\.webp$/, "-sm.webp"));
  }

  await recordAudit({
    action: "banner.update",
    entityType: "banner",
    entityId: id,
    before: {
      title: before.title,
      subtitle: before.subtitle,
      imageKey: before.imageKey,
      ctaLabel: before.ctaLabel,
      ctaHref: before.ctaHref,
      isActive: before.isActive,
      sortOrder: before.sortOrder,
    },
    after: {
      title: parsed.data.title,
      subtitle: parsed.data.subtitle,
      imageKey,
      ctaLabel: parsed.data.ctaLabel,
      ctaHref: parsed.data.ctaHref,
      isActive: parsed.data.isActive,
      sortOrder: parsed.data.sortOrder,
    },
  });

  revalidateBannerSurfaces();

  return { status: "success", message: `Banner "${parsed.data.title}" berhasil disimpan.` };
}

export async function deleteBanner(
  _previous: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  await requireAdmin();

  const id = readId(formData.get("id"));
  if (id === null) {
    return { status: "error", message: "Banner tidak ditemukan." };
  }
  const [before] = await db.select().from(banners).where(eq(banners.id, id)).limit(1);
  if (!before) {
    return { status: "error", message: "Banner tidak ditemukan." };
  }

  await db.delete(banners).where(eq(banners.id, id));

  if (before.imageKey) {
    await deleteMedia(before.imageKey);
    await deleteMedia(before.imageKey.replace(/\.webp$/, "-sm.webp"));
  }

  await recordAudit({
    action: "banner.delete",
    entityType: "banner",
    entityId: id,
    before: { title: before.title, imageKey: before.imageKey, sortOrder: before.sortOrder },
  });

  revalidateBannerSurfaces();

  return { status: "success", message: `Banner "${before.title}" berhasil dihapus.` };
}

export async function reorderBanners(
  _previous: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  await requireAdmin();

  const parsed = idListSchema.safeParse(formData.get("order") ?? "");
  if (!parsed.success) {
    return { status: "error", message: "Tidak ada banner untuk diurutkan." };
  }
  const ids = parsed.data;

  await db.transaction(async (tx) => {
    for (let index = 0; index < ids.length; index += 1) {
      await tx
        .update(banners)
        .set({ sortOrder: index, updatedAt: new Date() })
        .where(eq(banners.id, ids[index]!));
    }
  });

  await recordAudit({
    action: "banner.reorder",
    entityType: "banner",
    after: { order: ids },
  });

  revalidateBannerSurfaces();

  return { status: "success", message: "Urutan banner disimpan." };
}
