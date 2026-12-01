"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";

import { createProduct, updateProduct } from "@/app/actions/products";
import {
  IDLE_PRODUCT_STATE,
  MAX_PRODUCT_IMAGES,
  suggestSlug,
  type ProductFieldErrors,
} from "@/app/actions/product-state";
import { compressImageFile } from "@/lib/compress-image";
import { type DiscountType, discountAmount, effectivePrice, validateDiscountInput } from "@/lib/discount";
import { formatRupiah } from "@/lib/format";

type CategoryOption = { id: string; name: string };

type GalleryItem = {
  uid: string;
  kind: "existing" | "new";
  imageId?: string;
  storageKey?: string;
  file?: File;
  previewUrl?: string;
  alt: string;
};

export type ProductFormProduct = {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  discountType: DiscountType;
  discountValue: number;
  stock: number;
  categoryId: string | null;
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
  sizes: { size: string; stock: number }[];
};

type SizeRow = { uid: string; size: string; stock: string };

type Props =
  | { mode: "create"; categories: CategoryOption[]; onSuccess?: () => void }
  | {
      mode: "edit";
      categories: CategoryOption[];
      product: ProductFormProduct;
      images: { id: string; storageKey: string; alt: string }[];
      onSuccess?: () => void;
    };

function FieldError({ errors, field }: { errors?: ProductFieldErrors; field: keyof ProductFieldErrors }) {
  const message = errors?.[field];
  if (!message) return null;
  return (
    <p data-testid={`error-${field}`} className="mt-1 text-sm text-red-700">
      {message}
    </p>
  );
}

function toPreviewHtml(markdown: string): string {
  const escaped = markdown
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  return escaped
    .replace(/^### (.+)$/gm, "<h3>$1</h3>")
    .replace(/^## (.+)$/gm, "<h2>$1</h2>")
    .replace(/^# (.+)$/gm, "<h1>$1</h1>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/^- (.+)$/gm, "<li>$1</li>")
    .replace(/\n{2,}/g, "</p><p>")
    .replace(/^/, "<p>")
    .replace(/$/, "</p>");
}

export function ProductForm(props: Props) {
  const editing = props.mode === "edit";
  const initial = editing ? props.product : null;

  const [state, formAction, pending] = useActionState(
    editing ? updateProduct : createProduct,
    IDLE_PRODUCT_STATE,
  );

  const onSuccess = props.onSuccess;
  useEffect(() => {
    if (state.status === "success") onSuccess?.();
  }, [state, onSuccess]);

  const [name, setName] = useState(initial?.name ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugLocked, setSlugLocked] = useState(editing);
  const [price, setPrice] = useState(String(initial?.price ?? 0));
  const [discountType, setDiscountType] = useState<DiscountType>(initial?.discountType ?? "none");
  const [discountValue, setDiscountValue] = useState(String(initial?.discountValue ?? 0));
  const [description, setDescription] = useState(initial?.description ?? "");
  const [tab, setTab] = useState<"tulis" | "pratinjau">("tulis");
  const [gallery, setGallery] = useState<GalleryItem[]>(() => {
    if (!editing) return [];
    return props.images.map((image) => ({
      uid: image.id,
      kind: "existing" as const,
      imageId: image.id,
      storageKey: image.storageKey,
      alt: image.alt,
    }));
  });
  const [galleryError, setGalleryError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragIndex = useRef<number | null>(null);
  const [sizes, setSizes] = useState<SizeRow[]>(() =>
    (initial?.sizes ?? []).map((item, index) => ({
      uid: `size-${index}`,
      size: item.size,
      stock: String(item.stock),
    })),
  );

  const parsedPrice = useMemo(() => {
    const parsed = Number(price);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }, [price]);

  const parsedDiscountValue = useMemo(() => {
    const parsed = Number(discountValue);
    return Number.isFinite(parsed) ? parsed : 0;
  }, [discountValue]);

  const pricePreview = useMemo(() => {
    if (parsedPrice === null) return null;
    try {
      return formatRupiah(parsedPrice);
    } catch {
      return null;
    }
  }, [parsedPrice]);

  const discountPreview = useMemo(() => {
    if (parsedPrice === null || discountType === "none") return null;
    const fields = { price: parsedPrice, discountType, discountValue: parsedDiscountValue };
    return {
      problem: validateDiscountInput(fields),
      amount: discountAmount(fields),
      final: effectivePrice(fields),
    };
  }, [parsedPrice, discountType, parsedDiscountValue]);

  const errors = state.status === "error" ? state.fieldErrors : undefined;

  function handleNameChange(value: string) {
    setName(value);
    if (!slugLocked) {
      setSlug(suggestSlug(value));
    }
  }

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const incoming = await Promise.all(Array.from(fileList).map(compressImageFile));
    setGallery((current) => {
      const room = MAX_PRODUCT_IMAGES - current.length;
      if (incoming.length > room) {
        setGalleryError(`Maksimal ${MAX_PRODUCT_IMAGES} gambar. ${incoming.length - room} berkas diabaikan.`);
      } else {
        setGalleryError(null);
      }
      const accepted = incoming.slice(0, Math.max(0, room));
      return [
        ...current,
        ...accepted.map((file, index) => ({
          uid: `new-${Date.now()}-${index}-${file.name}`,
          kind: "new" as const,
          file,
          previewUrl: URL.createObjectURL(file),
          alt: "",
        })),
      ];
    });
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function moveItem(from: number, to: number) {
    setGallery((current) => {
      if (to < 0 || to >= current.length) return current;
      const next = [...current];
      const [moved] = next.splice(from, 1);
      if (!moved) return current;
      next.splice(to, 0, moved);
      return next;
    });
  }

  function makePrimary(index: number) {
    setGallery((current) => {
      const next = [...current];
      const [moved] = next.splice(index, 1);
      if (!moved) return current;
      next.unshift(moved);
      return next;
    });
  }

  function removeItem(index: number) {
    setGallery((current) => current.filter((_, position) => position !== index));
  }

  function addSizeRow() {
    setSizes((current) => [...current, { uid: `size-new-${Date.now()}`, size: "", stock: "0" }]);
  }

  function updateSizeRow(index: number, patch: Partial<Omit<SizeRow, "uid">>) {
    setSizes((current) =>
      current.map((row, position) => (position === index ? { ...row, ...patch } : row)),
    );
  }

  function removeSizeRow(index: number) {
    setSizes((current) => current.filter((_, position) => position !== index));
  }

  const sizeTotal = useMemo(
    () =>
      sizes.reduce((sum, row) => {
        const parsed = Number(row.stock);
        return Number.isFinite(parsed) && parsed > 0 ? sum + Math.floor(parsed) : sum;
      }, 0),
    [sizes],
  );

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    const payload = gallery.map((item, index) =>
      item.kind === "existing"
        ? { key: `existing:${item.imageId}`, alt: item.alt }
        : { key: `new:${index}`, alt: item.alt },
    );
    data.set("gallery", JSON.stringify(payload));
    data.set(
      "variants",
      JSON.stringify(
        sizes
          .map((row) => ({ size: row.size.trim(), stock: Number(row.stock) }))
          .filter((row) => row.size !== ""),
      ),
    );

    for (const [index, item] of gallery.entries()) {
      if (item.kind === "new" && item.file) {
        data.set(`new:${index}`, item.file);
      }
    }

    // The gallery is assembled in JS, so the action cannot be bound directly to
    // the <form action> prop. Dispatching it through startTransition keeps
    // useActionState's isPending in sync; calling it bare leaves the submit
    // button enabled during upload and React logs an error.
    startTransition(() => {
      formAction(data);
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6"
      data-testid="product-form"
      noValidate
    >
      {editing ? <input type="hidden" name="id" value={props.product.id} /> : null}

      {state.status !== "idle" ? (
        <p
          role={state.status === "error" ? "alert" : "status"}
          data-testid={state.status === "error" ? "product-error" : "product-success"}
          className={`rounded-md border px-4 py-3 text-sm ${
            state.status === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {state.message}
        </p>
      ) : null}

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-neutral-900">Informasi produk</h2>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="product-name" className="block text-sm font-medium text-neutral-700">
              Nama produk
            </label>
            <input
              id="product-name"
              name="name"
              required
              maxLength={120}
              value={name}
              onChange={(event) => handleNameChange(event.target.value)}
              placeholder="Contoh: Kaos Katun Hitam"
              className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
            />
            <FieldError errors={errors} field="name" />
          </div>

          <div className="sm:col-span-2">
            <div className="flex items-center justify-between">
              <label htmlFor="product-slug" className="block text-sm font-medium text-neutral-700">
                Slug URL
              </label>
              <label className="flex items-center gap-2 text-xs text-neutral-600">
                <input
                  type="checkbox"
                  checked={slugLocked}
                  onChange={(event) => setSlugLocked(event.target.checked)}
                  data-testid="slug-lock"
                />
                Atur manual
              </label>
            </div>
            <input
              id="product-slug"
              name="slug"
              required
              maxLength={80}
              value={slug}
              readOnly={!slugLocked}
              onChange={(event) => setSlug(event.target.value)}
              placeholder="kaos-katun-hitam"
              className={`mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 font-mono text-sm focus:border-neutral-900 focus:outline-none ${
                slugLocked ? "" : "bg-neutral-50 text-neutral-600"
              }`}
            />
            <p className="mt-1 text-xs text-neutral-500">Alamat publik: /produk/{slug || "…"}</p>
            <FieldError errors={errors} field="slug" />
          </div>

          <div>
            <label htmlFor="product-price" className="block text-sm font-medium text-neutral-700">
              Harga (Rupiah)
            </label>
            <input
              id="product-price"
              name="price"
              type="number"
              min={0}
              step={1}
              required
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              placeholder="125000"
              className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
            />
            <p data-testid="price-preview" className="mt-1 text-xs text-neutral-600">
              {pricePreview ?? "Masukkan angka bulat"}
            </p>
            <FieldError errors={errors} field="price" />
          </div>

          <div>
            <label htmlFor="product-discountType" className="block text-sm font-medium text-neutral-700">
              Diskon
            </label>
            <select
              id="product-discountType"
              name="discountType"
              value={discountType}
              onChange={(event) => setDiscountType(event.target.value as DiscountType)}
              className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
            >
              <option value="none">Tanpa diskon</option>
              <option value="percent">Persen (%)</option>
              <option value="amount">Nominal (Rp)</option>
            </select>
            <FieldError errors={errors} field="discountType" />
          </div>

          {discountType === "none" ? null : (
            <div>
              <label htmlFor="product-discountValue" className="block text-sm font-medium text-neutral-700">
                {discountType === "percent" ? "Besar diskon (%)" : "Potongan harga (Rupiah)"}
              </label>
              <input
                id="product-discountValue"
                name="discountValue"
                type="number"
                min={1}
                step={1}
                max={discountType === "percent" ? 100 : parsedPrice ?? undefined}
                value={discountValue}
                onChange={(event) => setDiscountValue(event.target.value)}
                placeholder={discountType === "percent" ? "20" : "25000"}
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
              />
              <p
                data-testid="discount-preview"
                className={`mt-1 text-xs ${discountPreview?.problem ? "text-red-700" : "text-neutral-600"}`}
              >
                {discountPreview === null
                  ? "Pilih jenis diskon lebih dulu"
                  : discountPreview.problem ??
                    `Hemat ${formatRupiah(discountPreview.amount)} — harga akhir ${formatRupiah(discountPreview.final)}`}
              </p>
              <FieldError errors={errors} field="discountValue" />
            </div>
          )}

          <div className="sm:col-span-2">
            <div className="flex items-center justify-between">
              <label htmlFor="product-stock" className="block text-sm font-medium text-neutral-700">
                Stok
              </label>
              <button
                type="button"
                onClick={() => addSizeRow()}
                data-testid="add-size"
                className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
              >
                Tambah ukuran
              </button>
            </div>

            {sizes.length === 0 ? (
              <div className="mt-2">
                <input
                  id="product-stock"
                  name="stock"
                  type="number"
                  min={0}
                  step={1}
                  required
                  defaultValue={initial?.stock ?? 0}
                  placeholder="0"
                  className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
                />
                <p data-testid="sizes-hint" className="mt-1 text-xs text-neutral-500">
                  Produk tanpa ukuran memakai satu stok. Tambah ukuran bila produk punya
                  beberapa varian.
                </p>
              </div>
            ) : (
              <ul data-testid="size-list" className="mt-2 space-y-2">
                {sizes.map((row, index) => (
                  <li
                    key={row.uid}
                    data-testid={`size-row-${index}`}
                    className="flex items-center gap-2 rounded-md border border-neutral-200 bg-neutral-50 p-2"
                  >
                    <input
                      value={row.size}
                      onChange={(event) => updateSizeRow(index, { size: event.target.value })}
                      maxLength={40}
                      placeholder="Ukuran, misal XL"
                      aria-label={`Nama ukuran ${index + 1}`}
                      data-testid={`size-name-${index}`}
                      className="min-w-0 flex-1 rounded-md border border-neutral-300 px-2 py-1.5 text-sm"
                    />
                    <input
                      value={row.stock}
                      onChange={(event) => updateSizeRow(index, { stock: event.target.value })}
                      type="number"
                      min={0}
                      step={1}
                      placeholder="0"
                      aria-label={`Stok ukuran ${index + 1}`}
                      data-testid={`size-stock-${index}`}
                      className="w-24 rounded-md border border-neutral-300 px-2 py-1.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => removeSizeRow(index)}
                      data-testid={`remove-size-${index}`}
                      className="rounded border border-red-200 px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50"
                    >
                      Hapus
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p data-testid="size-total" className="mt-2 text-xs text-neutral-600">
              Total stok: {sizeTotal}
            </p>
            <FieldError errors={errors} field="stock" />
          </div>

          <div>
            <label htmlFor="product-category" className="block text-sm font-medium text-neutral-700">
              Kategori
            </label>
            <select
              id="product-category"
              name="categoryId"
              defaultValue={initial?.categoryId ?? ""}
              className="mt-1 w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
            >
              <option value="">Tanpa kategori</option>
              {props.categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            <FieldError errors={errors} field="categoryId" />
          </div>

          <div>
            <label htmlFor="product-sortOrder" className="block text-sm font-medium text-neutral-700">
              Urutan tampil
            </label>
            <input
              id="product-sortOrder"
              name="sortOrder"
              type="number"
              min={0}
              max={9999}
              defaultValue={initial?.sortOrder ?? 0}
              className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
            />
            <FieldError errors={errors} field="sortOrder" />
          </div>

          <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row sm:gap-6">
            <label className="flex items-center gap-2 text-sm text-neutral-700">
              <input
                type="checkbox"
                name="isActive"
                defaultChecked={initial?.isActive ?? true}
                className="size-4"
              />
              Aktif (tampil di katalog publik)
            </label>
            <label className="flex items-center gap-2 text-sm text-neutral-700">
              <input
                type="checkbox"
                name="isFeatured"
                defaultChecked={initial?.isFeatured ?? false}
                className="size-4"
              />
              Unggulan
            </label>
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-neutral-900">Deskripsi</h2>
          <div role="tablist" className="flex gap-1 rounded-md bg-neutral-100 p-1">
            {(["tulis", "pratinjau"] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                onClick={() => setTab(value)}
                data-testid={`desc-tab-${value}`}
                className={`rounded px-3 py-1 text-xs font-medium capitalize ${
                  tab === value ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-600"
                }`}
              >
                {value}
              </button>
            ))}
          </div>
        </div>

        {tab === "tulis" ? (
          <textarea
            id="product-description"
            name="description"
            rows={10}
            maxLength={10000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Tulis deskripsi produk dalam format Markdown…"
            className="mt-3 w-full rounded-md border border-neutral-300 px-3 py-2 font-mono text-sm focus:border-neutral-900 focus:outline-none"
          />
        ) : (
          <>
            <input type="hidden" name="description" value={description} />
            <div
              data-testid="desc-preview"
              className="prose-sm mt-3 min-h-40 rounded-md border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-800"
              dangerouslySetInnerHTML={{ __html: toPreviewHtml(description) }}
            />
          </>
        )}
        <FieldError errors={errors} field="description" />
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-neutral-900">
            Galeri <span className="font-normal text-neutral-500">({gallery.length}/{MAX_PRODUCT_IMAGES})</span>
          </h2>
          <label className="cursor-pointer rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50">
            Tambah gambar
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(event) => void handleFiles(event.target.files)}
              data-testid="gallery-input"
              className="hidden"
            />
          </label>
        </div>

        {galleryError ? (
          <p data-testid="gallery-error" className="mt-2 text-sm text-amber-700">
            {galleryError}
          </p>
        ) : null}

        {gallery.length === 0 ? (
          <p className="mt-3 text-sm text-neutral-500">
            Belum ada gambar. JPEG, PNG, atau WebP, maksimal 5 MB per berkas.
          </p>
        ) : (
          <ul data-testid="gallery-list" className="mt-3 space-y-2">
            {gallery.map((item, index) => (
              <li
                key={item.uid}
                data-testid={`gallery-item-${index}`}
                draggable
                onDragStart={() => {
                  dragIndex.current = index;
                }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const from = dragIndex.current;
                  dragIndex.current = null;
                  if (from === null) return;
                  moveItem(from, index);
                }}
                className="flex items-center gap-3 rounded-md border border-neutral-200 bg-neutral-50 p-2"
              >
                <span className="cursor-grab text-neutral-400" aria-hidden="true">
                  ⠿
                </span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.kind === "existing" ? `/media/${item.storageKey}` : item.previewUrl}
                  alt=""
                  className="size-12 rounded object-cover"
                />
                <input
                  value={item.alt}
                  onChange={(event) =>
                    setGallery((current) =>
                      current.map((entry, position) =>
                        position === index ? { ...entry, alt: event.target.value } : entry,
                      ),
                    )
                  }
                  maxLength={255}
                  placeholder="Teks alternatif gambar"
                  aria-label={`Teks alternatif gambar ${index + 1}`}
                  className="min-w-0 flex-1 rounded-md border border-neutral-300 px-2 py-1.5 text-sm"
                />
                {index === 0 ? (
                  <span
                    data-testid="primary-badge"
                    className="rounded bg-neutral-900 px-2 py-1 text-[11px] font-medium text-white"
                  >
                    Utama
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => makePrimary(index)}
                    data-testid={`make-primary-${index}`}
                    className="rounded border border-neutral-300 px-2 py-1 text-[11px] font-medium text-neutral-700 hover:bg-white"
                  >
                    Jadikan utama
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => removeItem(index)}
                  data-testid={`remove-image-${index}`}
                  className="rounded border border-red-200 px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50"
                >
                  Hapus
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-neutral-500">
          Seret untuk mengubah urutan. Gambar pertama menjadi gambar utama.
        </p>
      </section>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          data-testid="product-submit"
          className="rounded-md bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-60"
        >
          {pending ? "Menyimpan…" : editing ? "Simpan perubahan" : "Buat produk"}
        </button>
        <Link href="/admin/produk" className="text-sm text-neutral-600 underline">
          Batal
        </Link>
      </div>
    </form>
  );
}
