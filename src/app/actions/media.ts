"use server";

import { revalidatePath } from "next/cache";

import { recordAudit } from "@/lib/audit";
import { deleteMedia, isValidMediaKey } from "@/lib/media";
import { findMediaUsage } from "@/lib/media-library";
import { requireAdmin } from "@/lib/session";

import type { MediaActionState } from "./media-state";

export async function deleteMediaEntry(
  _previous: MediaActionState,
  formData: FormData,
): Promise<MediaActionState> {
  await requireAdmin();

  const key = String(formData.get("key") ?? "");
  if (!isValidMediaKey(key)) {
    return { status: "error", message: "Berkas tidak valid.", code: "INVALID_KEY" };
  }

  const usage = await findMediaUsage(key);
  if (usage) {
    return {
      status: "error",
      message: `Gambar ini dipakai oleh ${usage.label}.`,
      code: "IN_USE",
    };
  }

  try {
    await deleteMedia(key);
    await deleteMedia(key.replace(/\.webp$/, "-sm.webp"));
  } catch {
    return {
      status: "error",
      message:
        "Berkas sedang dipakai proses lain. Tutup pratinjau gambar lalu coba lagi.",
    };
  }

  await recordAudit({
    action: "media.delete",
    entityType: "media",
    before: { key },
  });

  revalidatePath("/admin/media");
  return { status: "deleted", key };
}
