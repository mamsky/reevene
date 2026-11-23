import "server-only";

import { asc, inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import { productVariants } from "@/lib/db/schema";
import type { SizeOption } from "@/lib/size-options";

/**
 * Loads the per-size stock for a batch of products in one query.
 *
 * Listing pages render many cards at once, so fetching variants per card would
 * be an N+1. Products with no variant rows are simply absent from the map and
 * the caller falls back to the aggregate `products.stock` column.
 */
export async function loadSizeOptionsByProduct(
  productIds: string[],
): Promise<Map<string, SizeOption[]>> {
  const byProduct = new Map<string, SizeOption[]>();
  if (productIds.length === 0) {
    return byProduct;
  }

  const rows = await db
    .select({
      productId: productVariants.productId,
      size: productVariants.size,
      stock: productVariants.stock,
    })
    .from(productVariants)
    .where(inArray(productVariants.productId, productIds))
    .orderBy(asc(productVariants.sortOrder), asc(productVariants.size));

  for (const row of rows) {
    const list = byProduct.get(row.productId);
    if (list) {
      list.push({ size: row.size, stock: row.stock });
    } else {
      byProduct.set(row.productId, [{ size: row.size, stock: row.stock }]);
    }
  }

  return byProduct;
}
