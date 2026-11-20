import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";

import { isEditablePageSlug, PAGE_TITLES } from "@/app/actions/page-state";
import { PageEditorForm } from "@/components/admin/page-editor-form";
import { db } from "@/lib/db";
import { pages } from "@/lib/db/schema";
import { requireAdmin } from "@/lib/session";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;

  return {
    title: isEditablePageSlug(slug) ? `Halaman ${PAGE_TITLES[slug]}` : "Halaman",
    robots: { index: false, follow: false },
  };
}

export default async function EditPage({ params }: Params) {
  await requireAdmin();

  const { slug } = await params;

  if (!isEditablePageSlug(slug)) {
    notFound();
  }

  const rows = await db
    .select({ title: pages.title, bodyMarkdown: pages.bodyMarkdown })
    .from(pages)
    .where(eq(pages.slug, slug))
    .limit(1);

  const page = rows[0];

  if (!page) {
    notFound();
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Halaman {PAGE_TITLES[slug]}</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Isi halaman publik <code className="rounded bg-neutral-200 px-1 py-0.5 text-xs">/{slug}</code>. Mendukung
          Markdown.
        </p>
      </div>

      <div className="rounded-lg border border-neutral-200 bg-white p-6">
        <PageEditorForm slug={slug} title={page.title} bodyMarkdown={page.bodyMarkdown} />
      </div>
    </div>
  );
}
