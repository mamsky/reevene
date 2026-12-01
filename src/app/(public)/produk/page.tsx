import type { Route } from "next";
import Link from "next/link";
import { and, asc, count, desc, eq, gt, isNull, like, ne, sql } from "drizzle-orm";

import { ProductCard } from "@/components/product-card";
import { db } from "@/lib/db";
import { categories, productImages, products } from "@/lib/db/schema";
import { loadSizeOptionsByProduct } from "@/lib/product-sizes";
import { getSiteSettings } from "@/lib/settings";

const PAGE_SIZE = 24;
const MAX_QUERY_LENGTH = 100;

const PRODUCT_COLUMNS = {
  id: products.id,
  name: products.name,
  slug: products.slug,
  price: products.price,
  discountType: products.discountType,
  discountValue: products.discountValue,
  stock: products.stock,
};

const IMAGE_COLUMNS = {
  storageKey: productImages.storageKey,
  width: productImages.width,
  height: productImages.height,
  alt: productImages.alt,
};

type RawSearchParams = Promise<{
  kategori?: string | string[];
  q?: string | string[];
  page?: string | string[];
  diskon?: string | string[];
}>;

type Filters = { categorySlug: string; q: string; page: number; onlyDiscounted: boolean };

function firstValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function parseFilters(raw: Awaited<RawSearchParams>): Filters {
  const parsedPage = Number.parseInt(firstValue(raw.page), 10);
  const diskon = firstValue(raw.diskon).trim();

  return {
    categorySlug: firstValue(raw.kategori).trim(),
    q: firstValue(raw.q).trim().slice(0, MAX_QUERY_LENGTH),
    page: Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1,
    onlyDiscounted: diskon === "1" || diskon === "true",
  };
}

// `%` and `_` are LIKE wildcards, so a user typing them must match literally.
// The backslash is escaped first so it cannot neutralise the escapes we add.
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function buildHref(next: {
  categorySlug?: string;
  q?: string;
  page?: number;
  onlyDiscounted?: boolean;
}): Route {
  const params = new URLSearchParams();
  if (next.categorySlug) params.set("kategori", next.categorySlug);
  if (next.q) params.set("q", next.q);
  if (next.onlyDiscounted) params.set("diskon", "1");
  if (next.page && next.page > 1) params.set("page", String(next.page));

  const query = params.toString();
  return query ? `/produk?${query}` : "/produk";
}

export async function generateMetadata({ searchParams }: { searchParams: RawSearchParams }) {
  const [settings, raw] = await Promise.all([getSiteSettings(), searchParams]);
  const filters = parseFilters(raw);
  const brand = settings.brandName || "Reevene";

  let label = "Produk";

  if (filters.categorySlug) {
    const [match] = await db
      .select({ name: categories.name })
      .from(categories)
      .where(eq(categories.slug, filters.categorySlug))
      .limit(1);

    if (match) label = match.name;
  }

  if (filters.q) label = `Hasil pencarian untuk "${filters.q}"`;
  if (filters.onlyDiscounted && !filters.q) label = "Produk Diskon";
  if (filters.page > 1) label = `${label} - Halaman ${filters.page}`;

  return {
    title: { absolute: `${label} · ${brand}` },
    description: settings.seoDescription || `Katalog produk ${brand}.`,
    // Search result pages duplicate the catalogue and should not be indexed.
    robots: filters.q ? { index: false, follow: true } : undefined,
  };
}

function CategoryChip({
  href,
  active,
  count,
  children,
}: {
  href: Route;
  active: boolean;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      data-testid={active ? "category-chip-active" : "category-chip"}
      className={[
        "inline-flex items-center rounded-full px-3 py-1.5 text-sm font-medium transition",
        active
          ? "bg-brand-ink text-white"
          : "bg-brand-sand text-brand-ink-soft hover:bg-brand-gold/40",
      ].join(" ")}
    >
      {children}
      <span className="ml-1.5 text-xs tabular-nums opacity-70">{count}</span>
    </Link>
  );
}

export default async function ProductListPage({ searchParams }: { searchParams: RawSearchParams }) {
  const [raw, categoryRows] = await Promise.all([
    searchParams,
    db
      .select({ id: categories.id, name: categories.name, slug: categories.slug })
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.name)),
  ]);

  const filters = parseFilters(raw);
  const activeCategory =
    categoryRows.find((row) => row.slug === filters.categorySlug) ?? null;

  const searchFilter = filters.q ? like(products.name, `%${escapeLike(filters.q)}%`) : null;

  // Base filters describe "every product the public may see", matching the
  // search box and the discount toggle but not the category chip, so the
  // "Semua" chip keeps reporting the full total for the current scope while a
  // category is selected.
  const baseFilters = [eq(products.isActive, true), isNull(products.deletedAt)];
  if (searchFilter) baseFilters.push(searchFilter);
  if (filters.onlyDiscounted) {
    baseFilters.push(ne(products.discountType, "none"), gt(products.discountValue, 0));
  }

  const listFilters = [...baseFilters];
  if (activeCategory) {
    listFilters.push(eq(products.categoryId, activeCategory.id));
  } else if (filters.categorySlug) {
    // An unknown slug must show the empty state rather than silently listing
    // every product as if no filter had been requested.
    listFilters.push(sql`1 = 0`);
  }

  const [[totals], [allTotals], categoryCounts] = await Promise.all([
    db
      .select({ total: count() })
      .from(products)
      .where(and(...listFilters)),
    db
      .select({ total: count() })
      .from(products)
      .where(and(...baseFilters)),
    db
      .select({ categoryId: products.categoryId, total: count() })
      .from(products)
      .where(and(...baseFilters))
      .groupBy(products.categoryId),
  ]);

  const total = Number(totals?.total ?? 0);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(filters.page, pageCount);
  const offset = (page - 1) * PAGE_SIZE;

  const rows = await db
    .select({ product: PRODUCT_COLUMNS, image: IMAGE_COLUMNS })
    .from(products)
    .leftJoin(
      productImages,
      and(eq(productImages.productId, products.id), eq(productImages.isPrimary, true)),
    )
    .where(and(...listFilters))
    .orderBy(asc(products.sortOrder), desc(products.updatedAt))
    .limit(PAGE_SIZE)
    .offset(offset);

  const sizeOptions = await loadSizeOptionsByProduct(rows.map(({ product }) => product.id));

  const countByCategory = new Map<string, number>();
  for (const row of categoryCounts) {
    if (row.categoryId) countByCategory.set(row.categoryId, Number(row.total ?? 0));
  }
  const allCount = Number(allTotals?.total ?? 0);

  const heading = activeCategory
    ? activeCategory.name
    : filters.onlyDiscounted
      ? "Produk Diskon"
      : "Semua Produk";
  const startItem = total === 0 ? 0 : offset + 1;
  const endItem = Math.min(offset + PAGE_SIZE, total);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-brand-ink">{heading}</h1>
      <p className="mt-1 text-sm text-brand-ink-soft">
        {total === 0
          ? "Tidak ada produk untuk ditampilkan."
          : `${total} produk${filters.onlyDiscounted ? " sedang diskon" : ""}${
              filters.q ? ` cocok dengan "${filters.q}"` : ""
            }.`}
      </p>

      <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Filter kategori" data-testid="category-chips" className="flex flex-wrap gap-2">
          <CategoryChip
            href={buildHref({ q: filters.q, onlyDiscounted: filters.onlyDiscounted })}
            active={!filters.categorySlug}
            count={allCount}
          >
            Semua
          </CategoryChip>
          {categoryRows.map((category) => (
            <CategoryChip
              key={category.id}
              href={buildHref({
                categorySlug: category.slug,
                q: filters.q,
                onlyDiscounted: filters.onlyDiscounted,
              })}
              active={activeCategory?.id === category.id}
              count={countByCategory.get(category.id) ?? 0}
            >
              {category.name}
            </CategoryChip>
          ))}
        </nav>

        <nav aria-label="Filter diskon" className="flex flex-wrap gap-2">
          <Link
            href={buildHref({ categorySlug: filters.categorySlug, q: filters.q })}
            aria-current={filters.onlyDiscounted ? undefined : "page"}
            data-testid="discount-filter-off"
            className={[
              "inline-flex items-center rounded-full px-3 py-1.5 text-sm font-medium transition",
              filters.onlyDiscounted
                ? "bg-brand-sand text-brand-ink-soft hover:bg-brand-gold/40"
                : "bg-brand-ink text-white",
            ].join(" ")}
          >
            Semua harga
          </Link>
          <Link
            href={buildHref({
              categorySlug: filters.categorySlug,
              q: filters.q,
              onlyDiscounted: true,
            })}
            aria-current={filters.onlyDiscounted ? "page" : undefined}
            data-testid="discount-filter"
            className={[
              "inline-flex items-center rounded-full px-3 py-1.5 text-sm font-medium transition",
              filters.onlyDiscounted
                ? "bg-brand-orange text-white"
                : "bg-brand-orange/15 text-brand-orange-dark hover:bg-brand-orange/25",
            ].join(" ")}
          >
            Sedang diskon
          </Link>
        </nav>

        <form action="/produk" method="get" role="search" data-testid="search-form" className="flex gap-2">
          {activeCategory ? (
            <input type="hidden" name="kategori" value={activeCategory.slug} />
          ) : null}
          {filters.onlyDiscounted ? <input type="hidden" name="diskon" value="1" /> : null}
          <input
            type="search"
            name="q"
            defaultValue={filters.q}
            maxLength={MAX_QUERY_LENGTH}
            placeholder="Cari produk..."
            aria-label="Cari produk"
            data-testid="search-input"
            className="w-full rounded-lg border border-brand-gold/60 px-3 py-2 text-sm text-brand-ink placeholder:text-brand-ink-soft/60 focus:border-brand-orange focus:outline-none focus:ring-2 focus:ring-brand-orange/20 lg:w-64"
          />
          <button
            type="submit"
            data-testid="search-submit"
            className="rounded-lg bg-brand-ink px-4 py-2 text-sm font-semibold text-white hover:bg-brand-orange"
          >
            Cari
          </button>
        </form>
      </div>

      {rows.length === 0 ? (
        <div className="mt-12 rounded-xl border border-dashed border-brand-gold/60 px-6 py-16 text-center">
          <p data-testid="list-empty" className="text-sm text-brand-ink-soft">
            Tidak ada produk yang cocok.
          </p>
          <Link
            href="/produk"
            data-testid="list-reset"
            className="mt-3 inline-block text-sm font-medium text-brand-orange-dark hover:text-brand-ink"
          >
            Tampilkan semua produk
          </Link>
        </div>
      ) : (
        <>
          <div
            data-testid="product-list"
            className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4"
          >
            {rows.map(({ product, image }) => (
              <ProductCard
                key={product.slug}
                product={product}
                image={image}
                sizes={sizeOptions.get(product.id) ?? []}
              />
            ))}
          </div>

          <nav
            aria-label="Navigasi halaman"
            data-testid="pagination"
            className="mt-10 flex items-center justify-between gap-4 border-t border-brand-gold/40 pt-6"
          >
            {page > 1 ? (
              <Link
                href={buildHref({
                  categorySlug: filters.categorySlug,
                  q: filters.q,
                  onlyDiscounted: filters.onlyDiscounted,
                  page: page - 1,
                })}
                rel="prev"
                data-testid="pagination-prev"
                className="rounded-lg border border-brand-gold/60 px-3 py-2 text-sm font-medium text-brand-ink hover:bg-brand-sand"
              >
                Sebelumnya
              </Link>
            ) : (
              <span
                aria-disabled="true"
                className="rounded-lg border border-brand-gold/40 px-3 py-2 text-sm font-medium text-brand-ink-soft/60"
              >
                Sebelumnya
              </span>
            )}

            <p data-testid="pagination-status" className="text-sm text-brand-ink-soft">
              Halaman {page} dari {pageCount} · {startItem}&ndash;{endItem} dari {total} produk
            </p>

            {page < pageCount ? (
              <Link
                href={buildHref({
                  categorySlug: filters.categorySlug,
                  q: filters.q,
                  onlyDiscounted: filters.onlyDiscounted,
                  page: page + 1,
                })}
                rel="next"
                data-testid="pagination-next"
                className="rounded-lg border border-brand-gold/60 px-3 py-2 text-sm font-medium text-brand-ink hover:bg-brand-sand"
              >
                Berikutnya
              </Link>
            ) : (
              <span
                aria-disabled="true"
                className="rounded-lg border border-brand-gold/40 px-3 py-2 text-sm font-medium text-brand-ink-soft/60"
              >
                Berikutnya
              </span>
            )}
          </nav>
        </>
      )}
    </div>
  );
}
