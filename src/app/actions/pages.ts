"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { pages } from "@/lib/db/schema";
import { sanitizePageHtml } from "@/lib/markdown";
import { requireAdmin } from "@/lib/session";
import { pageUpdateSchema } from "@/lib/validation/page";

import { isEditablePageSlug, type PageActionState } from "./page-state";

function revalidatePageSurfaces(slug: string) {
  revalidatePath("/admin/halaman");
  revalidatePath(`/admin/halaman/${slug}`);
  revalidatePath(`/${slug}`);
  revalidatePath("/");
}

export async function updatePage(_previous: PageActionState, formData: FormData): Promise<PageActionState> {
  await requireAdmin();

  const slug = String(formData.get("slug") ?? "").trim();

  if (!isEditablePageSlug(slug)) {
    return { status: "error", message: "Halaman ini tidak bisa diubah." };
  }

  const existing = await db
    .select({ id: pages.id, title: pages.title, bodyHtml: pages.bodyHtml })
    .from(pages)
    .where(eq(pages.slug, slug))
    .limit(1);

  const before = existing[0];

  if (!before) {
    return { status: "error", message: "Halaman tidak ditemukan." };
  }

  const parsed = pageUpdateSchema.safeParse({
    id: before.id,
    title: formData.get("title"),
    bodyHtml: formData.get("bodyHtml") ?? "",
  });

  if (!parsed.success) {
    const fieldErrors: { title?: string; bodyHtml?: string } = {};

    for (const issue of parsed.error.issues) {
      const key = issue.path[0];

      if (key === "title" || key === "bodyHtml") {
        fieldErrors[key] ??= issue.message;
      }
    }

    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Data halaman tidak valid.",
      fieldErrors,
    };
  }

  const safeHtml = sanitizePageHtml(parsed.data.bodyHtml ?? "");

  await db
    .update(pages)
    .set({
      title: parsed.data.title,
      bodyHtml: safeHtml,
      updatedAt: new Date(),
    })
    .where(eq(pages.id, before.id));

  await recordAudit({
    action: "page.update",
    entityType: "page",
    entityId: before.id,
    before: { title: before.title, bodyHtml: before.bodyHtml },
    after: { title: parsed.data.title, bodyHtml: safeHtml },
  });

  revalidatePageSurfaces(slug);

  return { status: "success", message: `Halaman "${parsed.data.title}" berhasil disimpan.` };
}

/**
 * The editor preview must run through the exact same sanitiser as the public
 * page. Rendering preview HTML in the browser would need a second sanitiser
 * that could drift from this one.
 */
export async function previewPageHtml(html: string): Promise<string> {
  await requireAdmin();

  return sanitizePageHtml(html);
}
