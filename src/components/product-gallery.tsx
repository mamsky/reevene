"use client";

import { useId, useRef, useState } from "react";

/**
 * Image URLs are resolved on the server and passed in as plain strings: the
 * media helper is `server-only` (it touches the filesystem), so a Client
 * Component must never import it.
 */
export type GalleryImage = {
  id: string;
  src: string;
  srcSet: string;
  width: number;
  height: number;
  alt: string;
};

type ProductGalleryProps = {
  images: GalleryImage[];
  productName: string;
};

/**
 * Client Component because the active image is interactive state. Built on the
 * tablist pattern so screen readers announce the panel change and the arrow
 * keys behave the way a keyboard user expects from a thumbnail strip.
 */
export function ProductGallery({ images, productName }: ProductGalleryProps) {
  const [active, setActive] = useState(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const baseId = useId();

  if (images.length === 0) {
    return (
      <div
        data-testid="gallery-placeholder"
        className="aspect-square w-full rounded-xl bg-neutral-100"
        aria-hidden="true"
      />
    );
  }

  const safeIndex = Math.min(active, images.length - 1);
  const current = images[safeIndex];

  if (!current) {
    return null;
  }

  const panelId = `${baseId}-panel`;

  function focusTab(next: number) {
    const bounded = (next + images.length) % images.length;
    setActive(bounded);
    tabRefs.current[bounded]?.focus();
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      focusTab(safeIndex + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      focusTab(safeIndex - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusTab(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusTab(images.length - 1);
    }
  }

  return (
    <div data-testid="gallery" className="space-y-3">
      <div
        id={panelId}
        role="tabpanel"
        aria-live="polite"
        className="overflow-hidden rounded-xl border border-neutral-200 bg-white"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={current.id}
          src={current.src}
          srcSet={current.srcSet}
          sizes="(max-width: 1024px) 100vw, 50vw"
          width={current.width}
          height={current.height}
          alt={current.alt || productName}
          className="aspect-square w-full bg-neutral-100 object-cover"
        />
      </div>

      {images.length > 1 ? (
        <div
          role="tablist"
          aria-label={`Galeri ${productName}`}
          onKeyDown={onKeyDown}
          data-testid="gallery-thumbs"
          className="grid grid-cols-4 gap-2"
        >
          {images.map((image, index) => {
            const selected = index === safeIndex;

            return (
              <button
                key={image.id}
                type="button"
                role="tab"
                ref={(node) => {
                  tabRefs.current[index] = node;
                }}
                aria-selected={selected}
                aria-controls={panelId}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActive(index)}
                data-testid="gallery-thumb"
                className={`overflow-hidden rounded-md border-2 transition ${
                  selected ? "border-emerald-600" : "border-transparent hover:border-neutral-300"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={image.src}
                  width={image.width}
                  height={image.height}
                  alt={`Gambar ${index + 1} dari ${images.length}`}
                  loading="lazy"
                  decoding="async"
                  className="aspect-square w-full bg-neutral-100 object-cover"
                />
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
