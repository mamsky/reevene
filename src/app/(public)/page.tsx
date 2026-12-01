import type { Route } from "next";
import Link from "next/link";
import { and, asc, desc, eq, gt, isNull, ne } from "drizzle-orm";

import { ProductCard, type ProductCardData, type ProductCardProps } from "@/components/product-card";
import { db } from "@/lib/db";
import { loadSizeOptionsByProduct } from "@/lib/product-sizes";
import { banners, productImages, products } from "@/lib/db/schema";
import { mediaUrl } from "@/lib/media";
import { getSiteSettings } from "@/lib/settings";
import type { SizeOption } from "@/lib/size-options";

export const revalidate = 60;

const FEATURED_LIMIT = 8;
const DISCOUNT_LIMIT = 8;
const CATALOG_LIMIT = 12;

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

function productQuery() {
  return db
    .select({ product: PRODUCT_COLUMNS, image: IMAGE_COLUMNS })
    .from(products)
    .leftJoin(
      productImages,
      and(eq(productImages.productId, products.id), eq(productImages.isPrimary, true)),
    );
}

const visible = () => and(eq(products.isActive, true), isNull(products.deletedAt));
const order = () => [asc(products.sortOrder), desc(products.updatedAt)] as const;

/**
 * A discount row only counts when both halves say so: the type names the kind of
 * discount and the value has to be positive. Storing them separately means a
 * product whose discount was switched off can keep a stale value, so checking
 * only one column would surface a product that shows no discount at all.
 */
const discounted = () =>
  and(visible(), ne(products.discountType, "none"), gt(products.discountValue, 0));

export async function generateMetadata() {
  const settings = await getSiteSettings();

  // `seoTitle` is a complete title (it already names the brand), so opt out of
  // the root layout's `%s · Reevene` template instead of appending the brand twice.
  return {
    title: { absolute: settings.seoTitle || settings.brandName || "Katalog Produk" },
    description: settings.seoDescription || undefined,
  };
}

function SectionHeading({
  id,
  children,
  action,
}: {
  id: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-4">
      <h2 id={id} className="text-lg font-semibold tracking-tight text-brand-ink">
        {children}
      </h2>
      {action}
    </div>
  );
}

function ProductGrid({
  rows,
  sizeOptions,
}: {
  rows: { product: ProductCardData & { id: string }; image: ProductCardProps["image"] }[];
  sizeOptions: Map<string, SizeOption[]>;
}) {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {rows.map(({ product, image }) => (
        <ProductCard
          key={product.slug}
          product={product}
          image={image}
          sizes={sizeOptions.get(product.id) ?? []}
        />
      ))}
    </div>
  );
}

function BannerSection({ items }: { items: (typeof banners.$inferSelect)[] }) {
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="banner-heading" className="bg-brand-cream">
      <h2 id="banner-heading" className="sr-only">
        Promo
      </h2>
      <div
        data-testid="banner-strip"
        className="mx-auto flex max-w-6xl snap-x snap-mandatory gap-4 overflow-x-auto px-4 py-6"
      >
        {items.map((banner) => (
          <article
            key={banner.id}
            className="relative min-w-full snap-start overflow-hidden rounded-xl bg-brand-ink"
          >
            {banner.imageKey ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={mediaUrl(banner.imageKey)}
                alt=""
                className="h-56 w-full object-cover opacity-70 sm:h-72"
              />
            ) : (
              <div className="h-56 w-full bg-gradient-to-br from-brand-orange to-brand-ink sm:h-72" />
            )}

            <div className="absolute inset-0 flex flex-col justify-center gap-2 p-6 text-white sm:p-10">
              <p className="text-xl font-semibold sm:text-3xl">{banner.title}</p>
              {banner.subtitle ? (
                <p className="max-w-prose text-sm text-white/85 sm:text-base">{banner.subtitle}</p>
              ) : null}
              {banner.ctaLabel && banner.ctaHref ? (
                <Link
                  href={banner.ctaHref as Route}
                  className="mt-2 inline-flex w-fit rounded-lg bg-brand-cream px-4 py-2 text-sm font-semibold text-brand-ink"
                >
                  {banner.ctaLabel}
                </Link>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export default async function HomePage() {
  const [settings, bannerRows, featuredRows, discountRows, catalogRows] = await Promise.all([
    getSiteSettings(),
    db
      .select()
      .from(banners)
      .where(eq(banners.isActive, true))
      .orderBy(asc(banners.sortOrder), desc(banners.updatedAt)),
    productQuery()
      .where(and(visible(), eq(products.isFeatured, true)))
      .orderBy(...order())
      .limit(FEATURED_LIMIT),
    productQuery()
      .where(discounted())
      .orderBy(...order())
      .limit(DISCOUNT_LIMIT),
    productQuery()
      .where(visible())
      .orderBy(...order())
      .limit(CATALOG_LIMIT),
  ]);

  const catalogEmpty = catalogRows.length === 0;

  const sizeOptions = await loadSizeOptionsByProduct([
    ...new Set(
      [...featuredRows, ...discountRows, ...catalogRows].map(({ product }) => product.id),
    ),
  ]);

  return (
    <div>
      <h1 className="sr-only">{settings.brandName}</h1>
      <BannerSection items={bannerRows} />

      {featuredRows.length > 0 ? (
        <section aria-labelledby="featured-heading" className="mx-auto max-w-6xl px-4 pt-10">
          <SectionHeading id="featured-heading">Produk Unggulan</SectionHeading>
          <ProductGrid rows={featuredRows} sizeOptions={sizeOptions} />
        </section>
      ) : null}

      {discountRows.length > 0 ? (
        <section
          aria-labelledby="discount-heading"
          data-testid="discount-section"
          className="mx-auto max-w-6xl px-4 pt-10"
        >
          <SectionHeading
            id="discount-heading"
            action={
              <Link
                href="/produk?diskon=1"
                data-testid="discount-see-all"
                className="text-sm font-medium text-brand-orange-dark hover:text-brand-ink"
              >
                Lihat semua diskon
              </Link>
            }
          >
            Produk Diskon
          </SectionHeading>
          <ProductGrid rows={discountRows} sizeOptions={sizeOptions} />
        </section>
      ) : null}

      {catalogEmpty ? (
        <section className="mx-auto max-w-6xl px-4 py-16">
          <p data-testid="home-empty" className="text-sm text-brand-ink-soft">
            Belum ada produk yang ditampilkan.
          </p>
        </section>
      ) : (
        <section aria-labelledby="catalog-heading" className="mx-auto max-w-6xl px-4 py-10">
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <h2 id="catalog-heading" className="text-lg font-semibold tracking-tight text-brand-ink">
              Semua Produk
            </h2>
            <Link
              href="/produk"
              className="text-sm font-medium text-brand-orange-dark hover:text-brand-ink"
            >
              Lihat semua produk
            </Link>
          </div>
          <ProductGrid rows={catalogRows} sizeOptions={sizeOptions} />
        </section>
      )}
    </div>
  );
}
