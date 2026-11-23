import "server-only";

import { readFile, stat } from "node:fs/promises";

import { eq } from "drizzle-orm";
import sharp from "sharp";

import { db } from "@/lib/db";
import {
  banners,
  productImages,
  products,
  siteSettings,
} from "@/lib/db/schema";
import { listMediaKeys, resolveMediaPath } from "@/lib/media";

export type MediaUsageKind = "product" | "banner" | "logo";

export type MediaUsage = {
  kind: MediaUsageKind;
  label: string;
  href?: string;
};

export type MediaEntry = {
  key: string;
  thumbnailKey: string;
  width: number;
  height: number;
  bytes: number;
  usage: MediaUsage | null;
};

function isSmallVariant(key: string): boolean {
  return key.endsWith("-sm.webp");
}

function smallKeyFor(key: string): string {
  return key.replace(/\.webp$/, "-sm.webp");
}

async function buildUsageMap(): Promise<Map<string, MediaUsage>> {
  const usage = new Map<string, MediaUsage>();

  const imageRows = await db
    .select({
      storageKey: productImages.storageKey,
      name: products.name,
      slug: products.slug,
      deletedAt: products.deletedAt,
    })
    .from(productImages)
    .innerJoin(products, eq(productImages.productId, products.id));

  for (const row of imageRows) {
    const trashed = row.deletedAt ? " (di sampah)" : "";
    usage.set(row.storageKey, {
      kind: "product",
      label: `produk ${row.name}${trashed}`,
      href: `/admin/produk?q=${encodeURIComponent(row.slug)}`,
    });
  }

  const bannerRows = await db
    .select({ imageKey: banners.imageKey, title: banners.title })
    .from(banners);

  for (const row of bannerRows) {
    if (!row.imageKey) continue;
    usage.set(row.imageKey, {
      kind: "banner",
      label: `banner ${row.title}`,
      href: "/admin/banner",
    });
  }

  const settingsRows = await db
    .select({ logoKey: siteSettings.logoKey })
    .from(siteSettings)
    .where(eq(siteSettings.id, "singleton"))
    .limit(1);

  const logoKey = settingsRows[0]?.logoKey;
  if (logoKey) {
    usage.set(logoKey, {
      kind: "logo",
      label: "logo situs",
      href: "/admin/pengaturan",
    });
  }

  return usage;
}

export async function findMediaUsage(key: string): Promise<MediaUsage | null> {
  const usage = await buildUsageMap();
  return usage.get(key) ?? null;
}

export type MediaLibrary = {
  entries: MediaEntry[];
  orphanCount: number;
  totalBytes: number;
};

/**
 * One entry per stored image, keyed by the large variant. `-sm` files are
 * derived thumbnails and would otherwise double the grid; the logo has no
 * `-sm` at all, so its thumbnail falls back to the original key.
 */
export async function loadMediaLibrary(): Promise<MediaLibrary> {
  const keys = await listMediaKeys();
  const usage = await buildUsageMap();

  const largeKeys = keys.filter((key) => !isSmallVariant(key));
  const smallKeys = new Set(keys.filter(isSmallVariant));

  const entries: MediaEntry[] = [];

  for (const key of largeKeys) {
    const absolute = resolveMediaPath(key);
    const [info, buffer] = await Promise.all([stat(absolute), readFile(absolute)]);

    // sharp keeps a file descriptor open when given a path, which on Windows
    // blocks a later unlink (EBUSY). Reading the bytes first releases the handle
    // before the delete can run.
    const metadata = await sharp(buffer)
      .metadata()
      .catch(() => null);

    entries.push({
      key,
      thumbnailKey: smallKeys.has(smallKeyFor(key)) ? smallKeyFor(key) : key,
      width: metadata?.width ?? 0,
      height: metadata?.height ?? 0,
      bytes: info.size,
      usage: usage.get(key) ?? null,
    });
  }

  const totalBytes = entries.reduce((sum, entry) => sum + entry.bytes, 0);

  return {
    entries,
    orphanCount: entries.filter((entry) => entry.usage === null).length,
    totalBytes,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
