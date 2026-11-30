import { cache } from "react";
import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { pages } from "@/lib/db/schema";
import { fallbackParagraph, withBrand } from "@/lib/cms-page";
import { META_DESCRIPTION_LENGTH, htmlToPlainText, truncate } from "@/lib/product-jsonld";
import { getSiteSettings } from "@/lib/settings";

export const revalidate = 60;

const SLUG = "tentang";

type PageRow = { title: string; bodyHtml: string };

/**
 * A missing row must not 500 the route: the admin may simply not have filled
 * this page in yet, and the nav still links here.
 */
const loadPage = cache(async (): Promise<PageRow | null> => {
  const [row] = await db
    .select({ title: pages.title, bodyHtml: pages.bodyHtml })
    .from(pages)
    .where(eq(pages.slug, SLUG))
    .limit(1);

  return row ?? null;
});

export async function generateMetadata() {
  const [row, settings] = await Promise.all([loadPage(), getSiteSettings()]);
  const brand = settings.brandName || "Reevene";
  const heading = withBrand(row?.title || "Tentang", brand);
  const description = row ? truncate(htmlToPlainText(row.bodyHtml), META_DESCRIPTION_LENGTH) : "";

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
  const html = row?.bodyHtml ?? "";

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 data-testid="about-heading" className="text-2xl font-semibold tracking-tight text-brand-ink">
        {heading}
      </h1>

      {html ? (
        <div
          data-testid="about-body"
          className="markdown-body mt-6"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <p data-testid="about-fallback" className="mt-6 text-sm leading-relaxed text-brand-ink-soft">
          {fallbackParagraph(brand)}
        </p>
      )}
    </div>
  );
}
