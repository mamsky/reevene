import { cache } from "react";
import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { pages } from "@/lib/db/schema";
import { fallbackParagraph, stripLeadingHeading, withBrand } from "@/lib/cms-page";
import { renderMarkdown } from "@/lib/markdown";
import { META_DESCRIPTION_LENGTH, toPlainText, truncate } from "@/lib/product-jsonld";
import { getSiteSettings } from "@/lib/settings";

export const revalidate = 60;

const SLUG = "tentang";

type PageRow = { title: string; bodyMarkdown: string };

/**
 * A missing row must not 500 the route: the admin may simply not have filled
 * this page in yet, and the nav still links here.
 */
const loadPage = cache(async (): Promise<PageRow | null> => {
  const [row] = await db
    .select({ title: pages.title, bodyMarkdown: pages.bodyMarkdown })
    .from(pages)
    .where(eq(pages.slug, SLUG))
    .limit(1);

  return row ?? null;
});

export async function generateMetadata() {
  const [row, settings] = await Promise.all([loadPage(), getSiteSettings()]);
  const brand = settings.brandName || "Reevene";
  const heading = withBrand(row?.title || "Tentang", brand);
  const description = row ? truncate(toPlainText(row.bodyMarkdown), META_DESCRIPTION_LENGTH) : "";

  return {
    // `absolute` bypasses the root layout's `%s · Reevene` template.
    title: { absolute: heading },
    description: description || `Tentang ${brand}.`,
    alternates: { canonical: `/${SLUG}` },
  };
}

export default async function AboutPage() {
  const [row, settings] = await Promise.all([loadPage(), getSiteSettings()]);
  const brand = settings.brandName || "Reevene";
  const heading = withBrand(row?.title || "Tentang", brand);
  const body = row ? stripLeadingHeading(row.bodyMarkdown) : "";
  const html = renderMarkdown(body);

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 data-testid="about-heading" className="text-2xl font-semibold tracking-tight text-neutral-900">
        {heading}
      </h1>

      {html ? (
        <div
          data-testid="about-body"
          className="markdown-body mt-6"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <p data-testid="about-fallback" className="mt-6 text-sm leading-relaxed text-neutral-700">
          {fallbackParagraph(brand)}
        </p>
      )}
    </div>
  );
}
