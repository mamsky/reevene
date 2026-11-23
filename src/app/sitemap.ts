import type { MetadataRoute } from "next";
import { and, asc, eq, isNull } from "drizzle-orm";

import { db } from "@/lib/db";
import { categories, products } from "@/lib/db/schema";
import { env } from "@/env";

export const revalidate = 3600;

/**
 * Indexable public routes with their crawl hints.
 *
 * `/keranjang` is deliberately absent: it declares `robots: noindex` because it
 * renders nothing until a visitor adds a product, and a sitemap entry pointing
 * at a noindex URL is reported as a "submitted URL marked noindex" error.
 */
const STATIC_ROUTES = [
  { path: "/", changeFrequency: "daily", priority: 1 },
  { path: "/produk", changeFrequency: "daily", priority: 0.9 },
  { path: "/tentang", changeFrequency: "monthly", priority: 0.6 },
  { path: "/cara-pesan", changeFrequency: "monthly", priority: 0.6 },
  { path: "/kontak", changeFrequency: "monthly", priority: 0.6 },
] as const satisfies readonly {
  path: string;
  changeFrequency: NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;
  priority: number;
}[];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env.APP_URL.replace(/\/+$/, "");

  const [productRows, categoryRows] = await Promise.all([
    db
      .select({ slug: products.slug, updatedAt: products.updatedAt })
      .from(products)
      .where(and(eq(products.isActive, true), isNull(products.deletedAt)))
      .orderBy(asc(products.sortOrder), asc(products.slug)),
    db
      .select({ slug: categories.slug, updatedAt: categories.updatedAt })
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.slug)),
  ]);

  const staticEntries: MetadataRoute.Sitemap = STATIC_ROUTES.map((route) => ({
    url: `${base}${route.path}`,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  const categoryEntries: MetadataRoute.Sitemap = categoryRows.map((category) => ({
    url: `${base}/produk?kategori=${encodeURIComponent(category.slug)}`,
    lastModified: category.updatedAt,
    changeFrequency: "weekly",
    priority: 0.5,
  }));

  const productEntries: MetadataRoute.Sitemap = productRows.map((product) => ({
    url: `${base}/produk/${encodeURIComponent(product.slug)}`,
    lastModified: product.updatedAt,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [...staticEntries, ...categoryEntries, ...productEntries];
}
