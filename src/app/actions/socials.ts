"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { socialLinks } from "@/lib/db/schema";
import { requireAdmin } from "@/lib/session";
import { socialLinkSchema } from "@/lib/validation/socialLink";
import { readId, idListSchema } from "@/lib/validation/shared";

import type { ContentActionState, ContentFieldKey } from "./content-state";

const FIELD_KEYS: ContentFieldKey[] = ["platform", "label", "url", "sortOrder"];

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

function revalidateSocialSurfaces(): void {
  revalidatePath("/");
  revalidatePath("/kontak");
  revalidatePath("/admin/sosial");
}

function readSocialForm(formData: FormData) {
  return socialLinkSchema.safeParse({
    platform: formData.get("platform") ?? "",
    label: formData.get("label") ?? "",
    url: formData.get("url") ?? "",
    sortOrder: Number(formData.get("sortOrder") ?? 0),
    isActive: formData.get("isActive") ?? false,
  });
}

export async function createSocial(
  _previous: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  await requireAdmin();

  const parsed = readSocialForm(formData);
  if (!parsed.success) {
    const fieldErrors = fieldErrorsFrom(parsed.error.issues);
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Data tautan tidak valid.",
      fieldErrors,
    };
  }

  const id = crypto.randomUUID();

  await db.insert(socialLinks).values({
    id,
    platform: parsed.data.platform,
    label: parsed.data.label,
    url: parsed.data.url,
    sortOrder: parsed.data.sortOrder,
    isActive: parsed.data.isActive,
  });

  await recordAudit({
    action: "social.create",
    entityType: "socialLink",
    entityId: id,
    after: {
      platform: parsed.data.platform,
      label: parsed.data.label,
      url: parsed.data.url,
      sortOrder: parsed.data.sortOrder,
      isActive: parsed.data.isActive,
    },
  });

  revalidateSocialSurfaces();

  return { status: "success", message: `Tautan "${parsed.data.label}" berhasil dibuat.` };
}

export async function updateSocial(
  _previous: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  await requireAdmin();

  const id = readId(formData.get("id"));
  if (id === null) {
    return { status: "error", message: "Tautan tidak ditemukan." };
  }
  const parsed = readSocialForm(formData);
  if (!parsed.success) {
    const fieldErrors = fieldErrorsFrom(parsed.error.issues);
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Data tautan tidak valid.",
      fieldErrors,
    };
  }

  const [before] = await db.select().from(socialLinks).where(eq(socialLinks.id, id)).limit(1);
  if (!before) {
    return { status: "error", message: "Tautan tidak ditemukan." };
  }

  await db
    .update(socialLinks)
    .set({
      platform: parsed.data.platform,
      label: parsed.data.label,
      url: parsed.data.url,
      sortOrder: parsed.data.sortOrder,
      isActive: parsed.data.isActive,
    })
    .where(eq(socialLinks.id, id));

  await recordAudit({
    action: "social.update",
    entityType: "socialLink",
    entityId: id,
    before: {
      platform: before.platform,
      label: before.label,
      url: before.url,
      sortOrder: before.sortOrder,
      isActive: before.isActive,
    },
    after: {
      platform: parsed.data.platform,
      label: parsed.data.label,
      url: parsed.data.url,
      sortOrder: parsed.data.sortOrder,
      isActive: parsed.data.isActive,
    },
  });

  revalidateSocialSurfaces();

  return { status: "success", message: `Tautan "${parsed.data.label}" berhasil disimpan.` };
}

export async function deleteSocial(
  _previous: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  await requireAdmin();

  const id = readId(formData.get("id"));
  if (id === null) {
    return { status: "error", message: "Tautan tidak ditemukan." };
  }
  const [before] = await db.select().from(socialLinks).where(eq(socialLinks.id, id)).limit(1);
  if (!before) {
    return { status: "error", message: "Tautan tidak ditemukan." };
  }

  await db.delete(socialLinks).where(eq(socialLinks.id, id));

  await recordAudit({
    action: "social.delete",
    entityType: "socialLink",
    entityId: id,
    before: { platform: before.platform, label: before.label, url: before.url },
  });

  revalidateSocialSurfaces();

  return { status: "success", message: `Tautan "${before.label}" berhasil dihapus.` };
}

export async function reorderSocials(
  _previous: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  await requireAdmin();

  const parsed = idListSchema.safeParse(formData.get("order") ?? "");
  if (!parsed.success) {
    return { status: "error", message: "Tidak ada tautan untuk diurutkan." };
  }
  const ids = parsed.data;

  await db.transaction(async (tx) => {
    for (let index = 0; index < ids.length; index += 1) {
      await tx
        .update(socialLinks)
        .set({ sortOrder: index })
        .where(eq(socialLinks.id, ids[index]!));
    }
  });

  await recordAudit({
    action: "social.reorder",
    entityType: "socialLink",
    after: { order: ids },
  });

  revalidateSocialSurfaces();

  return { status: "success", message: "Urutan tautan disimpan." };
}
