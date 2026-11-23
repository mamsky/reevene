export type SizeOption = { size: string; stock: number };

/**
 * A product with no variant rows keeps using the aggregate `products.stock`
 * column, so the catalogue shows one synthetic "All size" option instead of an
 * empty picker. Kept as a pure function so the fallback rule is unit-testable
 * without a database.
 */
export function resolveSizeOptions(sizes: SizeOption[], fallbackStock: number): SizeOption[] {
  if (sizes.length > 0) {
    return sizes;
  }
  return [{ size: "All size", stock: fallbackStock }];
}

export function totalStockOf(options: SizeOption[]): number {
  return options.reduce((sum, item) => sum + (Number.isFinite(item.stock) ? item.stock : 0), 0);
}

export function firstAvailableSize(options: SizeOption[]): SizeOption | null {
  return options.find((item) => item.stock > 0) ?? null;
}
