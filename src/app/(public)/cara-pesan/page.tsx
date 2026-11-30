import { cache } from "react";
import { asc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { orderSteps, pages } from "@/lib/db/schema";
import { fallbackParagraph, withBrand } from "@/lib/cms-page";
import { META_DESCRIPTION_LENGTH, htmlToPlainText, truncate } from "@/lib/product-jsonld";
import { getSiteSettings } from "@/lib/settings";

export const revalidate = 60;

const SLUG = "cara-pesan";

type Loaded = {
  page: { title: string; bodyHtml: string } | null;
  steps: { id: string; title: string; description: string }[];
};

/**
 * Wrapped in `cache` so `generateMetadata` and the page body share one pair of
 * queries per request.
 */
const loadContent = cache(async (): Promise<Loaded> => {
  const [pageRows, stepRows] = await Promise.all([
    db
      .select({ title: pages.title, bodyHtml: pages.bodyHtml })
      .from(pages)
      .where(eq(pages.slug, SLUG))
      .limit(1),
    db
      .select({
        id: orderSteps.id,
        title: orderSteps.title,
        description: orderSteps.description,
      })
      .from(orderSteps)
      .where(eq(orderSteps.isActive, true))
      .orderBy(asc(orderSteps.sortOrder), asc(orderSteps.id)),
  ]);

  return { page: pageRows[0] ?? null, steps: stepRows };
});

export async function generateMetadata() {
  const [content, settings] = await Promise.all([loadContent(), getSiteSettings()]);
  const brand = settings.brandName || "Reevene";
  const heading = withBrand(content.page?.title || "Cara Pesan", brand);
  const description = content.page
    ? truncate(htmlToPlainText(content.page.bodyHtml), META_DESCRIPTION_LENGTH)
    : "";

  return {
    // `absolute` bypasses the root layout's `%s · Reevene` template.
    title: { absolute: heading },
    description: description || `Cara memesan produk di ${brand}.`,
    alternates: { canonical: `/${SLUG}` },
  };
}

export default async function HowToOrderPage() {
  const [content, settings] = await Promise.all([loadContent(), getSiteSettings()]);
  const brand = settings.brandName || "Reevene";
  const heading = withBrand(content.page?.title || "Cara Pesan", brand);
  const html = content.page?.bodyHtml ?? "";

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 data-testid="order-heading" className="text-2xl font-semibold tracking-tight text-brand-ink">
        {heading}
      </h1>

      {html ? (
        <div
          data-testid="order-body"
          className="markdown-body mt-6"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : content.steps.length === 0 ? (
        <p data-testid="order-fallback" className="mt-6 text-sm leading-relaxed text-brand-ink-soft">
          {fallbackParagraph(brand)}
        </p>
      ) : null}

      {content.steps.length > 0 ? (
        <section aria-labelledby="langkah-heading" className="mt-10">
          <h2
            id="langkah-heading"
            className="text-sm font-semibold uppercase tracking-wide text-brand-ink-soft/80"
          >
            Langkah-langkah
          </h2>
          <ol data-testid="order-steps" className="mt-4 space-y-5">
            {content.steps.map((step, index) => (
              <li
                key={step.id}
                data-testid="order-step"
                className="flex gap-4 rounded-xl border border-brand-gold/40 p-5"
              >
                <span
                  aria-hidden="true"
                  data-testid="order-step-number"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-ink text-sm font-semibold tabular-nums text-white"
                >
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-brand-ink">{step.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-brand-ink-soft">{step.description}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
