import Link from "next/link";

import { CardPurchase } from "@/components/card-purchase";
import { formatRupiah } from "@/lib/format";
import { mediaUrl, smallMediaUrl } from "@/lib/media";
import { resolveSizeOptions, totalStockOf, type SizeOption } from "@/lib/size-options";
import type { Product, ProductImage } from "@/lib/db/schema";

export type ProductCardData = Pick<Product, "name" | "slug" | "price" | "stock">;

export type ProductCardProps = {
  product: ProductCardData;
  image?: Pick<ProductImage, "storageKey" | "width" | "height" | "alt"> | null;
  sizes?: SizeOption[];
};

function ProductImage({ image }: { image: ProductCardProps["image"] }) {
  if (!image) {
    return (
      <div
        data-testid="product-image-placeholder"
        className="aspect-square w-full bg-neutral-100"
        aria-hidden="true"
      />
    );
  }

  return (
    // Hand-written <img> so the intrinsic width/height come straight from the
    // database row and the browser can reserve space before the bytes arrive.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={mediaUrl(image.storageKey)}
      srcSet={`${mediaUrl(image.storageKey)} 1600w, ${smallMediaUrl(image.storageKey)} 640w`}
      sizes="(max-width: 640px) 50vw, 25vw"
      width={image.width}
      height={image.height}
      alt={image.alt}
      loading="lazy"
      decoding="async"
      className="aspect-square w-full bg-neutral-100 object-cover"
    />
  );
}

export function ProductCard({ product, image = null, sizes = [] }: ProductCardProps) {
  const totalStock = totalStockOf(resolveSizeOptions(sizes, product.stock));
  const soldOut = totalStock === 0;

  return (
    <article
      data-testid="product-card"
      className={`group overflow-hidden rounded-xl border border-neutral-200 bg-white ${
        soldOut ? "opacity-60" : ""
      }`}
    >
      <Link href={`/produk/${product.slug}`} className="block">
        <ProductImage image={image} />
      </Link>

      <div className="space-y-1 p-3">
        <Link
          href={`/produk/${product.slug}`}
          className="line-clamp-2 text-sm font-medium text-neutral-900 hover:underline"
        >
          {product.name}
        </Link>

        <p className="text-sm font-semibold text-neutral-900">{formatRupiah(product.price)}</p>

        <p
          data-testid={soldOut ? "stock-badge-out" : "stock-badge-in"}
          className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${
            soldOut ? "bg-neutral-200 text-neutral-600" : "bg-emerald-50 text-emerald-700"
          }`}
        >
          {soldOut ? "Stok habis" : `Tersedia · ${totalStock} unit`}
        </p>

        <CardPurchase
          slug={product.slug}
          name={product.name}
          price={product.price}
          sizes={sizes}
          fallbackStock={product.stock}
          className="mt-1"
        />
      </div>
    </article>
  );
}
