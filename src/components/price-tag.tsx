import { discountLabel, effectivePrice, hasDiscount, type DiscountType } from "@/lib/discount";
import { formatRupiah } from "@/lib/format";

export type PriceTagProps = {
  price: number;
  discountType?: DiscountType;
  discountValue?: number;
  className?: string;
};

/**
 * The single source of truth for how a price is displayed: the payable amount,
 * plus the struck-through original and a discount badge when one is active. All
 * price surfaces use it so the catalog, product page and admin table cannot
 * disagree about what a discount costs. Font size comes from `className` so the
 * card and the product page can share the markup.
 */
export function PriceTag({ price, discountType = "none", discountValue = 0, className = "" }: PriceTagProps) {
  const fields = { price, discountType, discountValue };
  const discounted = hasDiscount(fields);
  const final = discounted ? effectivePrice(fields) : price;
  const label = discountLabel(fields);

  return (
    <span className={`flex flex-wrap items-baseline gap-x-2 gap-y-1 ${className}`}>
      <span data-testid="price-final" className="font-semibold text-brand-ink">
        {formatRupiah(final)}
      </span>
      {discounted ? (
        <>
          <s data-testid="price-original" className="text-[0.8em] font-normal text-brand-ink-soft">
            {formatRupiah(price)}
          </s>
          <span
            data-testid="discount-badge"
            className="rounded bg-brand-orange/15 px-1.5 py-0.5 text-[11px] font-semibold text-brand-orange-dark"
          >
            -{label}
          </span>
        </>
      ) : null}
    </span>
  );
}
