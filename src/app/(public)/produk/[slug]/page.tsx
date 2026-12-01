import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { and, asc, desc, eq, isNull, ne } from "drizzle-orm";

import { env } from "@/env";
import { ProductCard } from "@/components/product-card";
import { ProductGallery } from "@/components/product-gallery";
import { PriceTag } from "@/components/price-tag";
import { ProductPurchase } from "@/components/product-purchase";
import { db } from "@/lib/db";
import { loadSizeOptionsByProduct } from "@/lib/product-sizes";
import { categories, productImages, products, productVariants } from "@/lib/db/schema";
import { effectivePrice } from "@/lib/discount";
import { mediaUrl, smallMediaUrl } from "@/lib/media";
import { renderMarkdown } from "@/lib/markdown";
import {
  buildProductJsonLd,
  META_DESCRIPTION_LENGTH,
  serializeJsonLd,
  toPlainText,
  truncate,
} from "@/lib/product-jsonld";
import { getSiteSettings } from "@/lib/settings";

export const revalidate = 60;

const RELATED_LIMIT = 4;

type PageProps = { params: Promise<{ slug: string }> };

/**
 * Wrapped in `cache` so `generateMetadata` and the page body share one query
 * per request instead of hitting the database twice for the same row.
 */
const loadProduct = cache(async (slug: string) => {
  const [row] = await db
    .select()
    .from(products)
    .where(and(eq(products.slug, slug), eq(products.isActive, true), isNull(products.deletedAt)))
    .limit(1);

  return row ?? null;
});

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params;
  const [product, settings] = await Promise.all([loadProduct(slug), getSiteSettings()]);

  if (!product) {
    return { title: "Produk tidak ditemukan" };
  }

  const description = truncate(toPlainText(product.description), META_DESCRIPTION_LENGTH);

  const [primaryImage] = await db
    .select({ storageKey: productImages.storageKey, alt: productImages.alt })
    .from(productImages)
    .where(eq(productImages.productId, product.id))
    .orderBy(desc(productImages.isPrimary), asc(productImages.sortOrder), asc(productImages.id))
    .limit(1);

  return {
    // `absolute` opts out of the root layout's `%s · Reevene` template, which
    // would otherwise append the brand a second time.
    title: { absolute: `${product.name} - ${settings.brandName}` },
    description: description || undefined,
    alternates: { canonical: `/produk/${product.slug}` },
    openGraph: {
      type: "website",
      title: product.name,
      description: description || undefined,
      url: `${env.APP_URL}/produk/${product.slug}`,
      images: primaryImage
        ? [
            {
              url: `${env.APP_URL}${mediaUrl(primaryImage.storageKey)}`,
              alt: primaryImage.alt || product.name,
            },
          ]
        : undefined,
    },
  };
}

export default async function ProductDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const product = await loadProduct(slug);

  if (!product) {
    notFound();
  }

  const [settings, images, categoryRow, sizes] = await Promise.all([
    getSiteSettings(),
    db
      .select()
      .from(productImages)
      .where(eq(productImages.productId, product.id))
      .orderBy(asc(productImages.sortOrder), asc(productImages.id)),
    product.categoryId
      ? db
          .select({ name: categories.name, slug: categories.slug })
          .from(categories)
          .where(eq(categories.id, product.categoryId))
          .limit(1)
      : Promise.resolve([]),
    db
      .select({ size: productVariants.size, stock: productVariants.stock })
      .from(productVariants)
      .where(eq(productVariants.productId, product.id))
      .orderBy(asc(productVariants.sortOrder), asc(productVariants.size)),
  ]);

  const category = categoryRow[0] ?? null;

  const totalStock = sizes.length > 0 ? sizes.reduce((sum, item) => sum + item.stock, 0) : product.stock;
  const soldOut = totalStock === 0;
  const payablePrice = effectivePrice({
    price: product.price,
    discountType: product.discountType,
    discountValue: product.discountValue,
  });

  const related = product.categoryId
    ? await db
        .select({
          id: products.id,
          name: products.name,
          slug: products.slug,
          price: products.price,
          discountType: products.discountType,
          discountValue: products.discountValue,
          stock: products.stock,
        })
        .from(products)
        .where(
          and(
            eq(products.categoryId, product.categoryId),
            ne(products.id, product.id),
            eq(products.isActive, true),
            isNull(products.deletedAt),
          ),
        )
        .orderBy(asc(products.sortOrder), desc(products.updatedAt))
        .limit(RELATED_LIMIT)
    : [];

  const relatedSizes = await loadSizeOptionsByProduct(related.map((item) => item.id));

  const galleryImages = images.map((image) => ({
    id: image.id,
    src: mediaUrl(image.storageKey),
    srcSet: `${mediaUrl(image.storageKey)} 1600w, ${smallMediaUrl(image.storageKey)} 640w`,
    width: image.width,
    height: image.height,
    alt: image.alt,
  }));

  const jsonLd = buildProductJsonLd({
    name: product.name,
    slug: product.slug,
    description: product.description,
    price: payablePrice,
    stock: product.stock,
    imageUrls: images.map((image) => `${env.APP_URL}${mediaUrl(image.storageKey)}`),
    baseUrl: env.APP_URL,
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-brand-ink-soft/80">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/" className="hover:text-brand-ink hover:underline">
              Beranda
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href="/produk" className="hover:text-brand-ink hover:underline">
              Produk
            </Link>
          </li>
          {category ? (
            <>
              <li aria-hidden="true">/</li>
              <li>
                <Link
                  href={`/produk?kategori=${category.slug}`}
                  className="hover:text-brand-ink hover:underline"
                >
                  {category.name}
                </Link>
              </li>
            </>
          ) : null}
          <li aria-hidden="true">/</li>
          <li className="truncate text-brand-ink">{product.name}</li>
        </ol>
      </nav>

      <div className="grid gap-8 lg:grid-cols-2">
        <ProductGallery images={galleryImages} productName={product.name} />

        <div className="space-y-5">
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight text-brand-ink">
              {product.name}
            </h1>
            <PriceTag
              price={product.price}
              discountType={product.discountType}
              discountValue={product.discountValue}
              className="text-2xl"
            />
            <p
              data-testid={soldOut ? "stock-badge-out" : "stock-badge-in"}
              className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${
                soldOut ? "bg-brand-sand text-brand-ink-soft" : "bg-brand-mint/25 text-brand-orange-dark"
              }`}
            >
              {soldOut ? "Stok habis" : `Tersedia · ${totalStock} unit`}
            </p>
          </div>

          <ProductPurchase
            slug={product.slug}
            name={product.name}
            price={payablePrice}
            sizes={sizes}
            fallbackStock={product.stock}
            brandName={settings.brandName}
            waNumber={settings.waNumber}
            waMessageTemplate={settings.waMessageTemplate}
          />

          <p className="text-xs text-brand-ink-soft/80">
            Pesanan diteruskan ke WhatsApp. Tidak ada pembayaran di situs ini.
          </p>

          {product.description.trim() ? (
            <section aria-labelledby="deskripsi-heading" className="border-t border-brand-gold/40 pt-5">
              <h2
                id="deskripsi-heading"
                className="mb-3 text-sm font-semibold uppercase tracking-wide text-brand-ink-soft/80"
              >
                Deskripsi
              </h2>
              <div
                data-testid="product-description"
                className="markdown-body"
                dangerouslySetInnerHTML={{ __html: renderMarkdown(product.description) }}
              />
            </section>
          ) : null}
        </div>
      </div>

      {related.length > 0 ? (
        <section aria-labelledby="terkait-heading" className="mt-14">
          <h2 id="terkait-heading" className="mb-4 text-lg font-semibold tracking-tight text-brand-ink">
            Produk terkait
          </h2>
          <div
            data-testid="related-products"
            className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
          >
            {related.map((item) => (
              <ProductCard
                key={item.slug}
                product={item}
                sizes={relatedSizes.get(item.id) ?? []}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Escaping `<` keeps an admin-authored `</script>` inside the JSON payload. */}
      <script
        type="application/ld+json"
        data-testid="product-jsonld"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
    </div>
  );
}
