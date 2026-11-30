"use client";

import { useActionState } from "react";

import { createBanner, deleteBanner, reorderBanners, updateBanner } from "@/app/actions/banners";
import { IDLE_CONTENT_STATE, type ContentActionState, type ContentFieldKey } from "@/app/actions/content-state";
import { compressFileInput } from "@/lib/compress-image";

const inputClass =
  "mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none";
const labelClass = "block text-sm font-medium text-neutral-700";

function FieldError({ state, field }: { state: ContentActionState; field: ContentFieldKey }) {
  if (state.status !== "error") return null;
  const message = state.fieldErrors?.[field];
  if (!message) return null;
  return (
    <p role="alert" data-testid={`error-${field}`} className="mt-1 text-xs text-red-700">
      {message}
    </p>
  );
}

export type BannerRow = {
  id: string;
  title: string;
  subtitle: string | null;
  imageKey: string | null;
  ctaLabel: string | null;
  ctaHref: string | null;
  isActive: boolean;
  sortOrder: number;
};

export function BannerForm({ banner }: { banner?: BannerRow }) {
  const editing = Boolean(banner);
  const [state, action, pending] = useActionState(
    editing ? updateBanner : createBanner,
    IDLE_CONTENT_STATE,
  );

  return (
    <form action={action} className="space-y-3" data-testid="banner-form">
      {banner ? <input type="hidden" name="id" value={banner.id} /> : null}
      {banner?.imageKey ? <input type="hidden" name="imageKey" value={banner.imageKey} /> : null}
      <div>
        <label htmlFor="banner-title" className={labelClass}>
          Judul
        </label>
        <input
          id="banner-title"
          name="title"
          required
          maxLength={120}
          defaultValue={banner?.title ?? ""}
          placeholder="Contoh: Promo Akhir Tahun"
          className={inputClass}
        />
        <FieldError state={state} field="title" />
      </div>
      <div>
        <label htmlFor="banner-subtitle" className={labelClass}>
          Subjudul <span className="font-normal text-neutral-500">(opsional)</span>
        </label>
        <input
          id="banner-subtitle"
          name="subtitle"
          maxLength={200}
          defaultValue={banner?.subtitle ?? ""}
          placeholder="Diskon hingga 30% untuk semua kategori"
          className={inputClass}
        />
        <FieldError state={state} field="subtitle" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="banner-ctaLabel" className={labelClass}>
            Label tombol <span className="font-normal text-neutral-500">(opsional)</span>
          </label>
          <input
            id="banner-ctaLabel"
            name="ctaLabel"
            maxLength={40}
            defaultValue={banner?.ctaLabel ?? ""}
            placeholder="Lihat promo"
            className={inputClass}
          />
          <FieldError state={state} field="ctaLabel" />
        </div>
        <div>
          <label htmlFor="banner-ctaHref" className={labelClass}>
            Tautan tombol <span className="font-normal text-neutral-500">(opsional)</span>
          </label>
          <input
            id="banner-ctaHref"
            name="ctaHref"
            maxLength={500}
            defaultValue={banner?.ctaHref ?? ""}
            placeholder="/produk"
            className={inputClass}
          />
          <FieldError state={state} field="ctaHref" />
        </div>
      </div>
      <div>
        <label htmlFor="banner-image" className={labelClass}>
          Gambar <span className="font-normal text-neutral-500">(opsional)</span>
        </label>
        <input
          id="banner-image"
          name="image"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          data-testid="banner-image-input"
          onChange={(event) => void compressFileInput(event.currentTarget)}
          className="mt-1 block w-full text-sm text-neutral-700 file:mr-3 file:rounded-md file:border-0 file:bg-neutral-900 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white"
        />
        <FieldError state={state} field="imageKey" />
        {banner?.imageKey ? (
          <p className="mt-1 text-xs text-neutral-500">
            Gambar aktif: <code className="font-mono">{banner.imageKey}</code>
          </p>
        ) : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="banner-sortOrder" className={labelClass}>
            Urutan
          </label>
          <input
            id="banner-sortOrder"
            name="sortOrder"
            type="number"
            min={0}
            max={9999}
            defaultValue={banner?.sortOrder ?? 0}
            className={inputClass}
          />
          <FieldError state={state} field="sortOrder" />
        </div>
        <div className="sm:pt-6">
          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={banner?.isActive ?? true}
              className="size-4 rounded border-neutral-300"
            />
            Tampilkan di beranda
          </label>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-60"
        >
          {pending ? "Menyimpan…" : editing ? "Simpan" : "Tambah banner"}
        </button>
        {state.status === "success" ? (
          <p role="status" data-testid="banner-success" className="text-sm text-emerald-700">
            {state.message}
          </p>
        ) : null}
        {state.status === "error" ? (
          <p role="alert" data-testid="banner-error" className="text-sm text-red-700">
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}

export function DeleteBannerForm({ id, title }: { id: string; title: string }) {
  const [state, action, pending] = useActionState(deleteBanner, IDLE_CONTENT_STATE);

  return (
    <form action={action} data-testid={`delete-banner-${id}`}>
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        onClick={(event) => {
          if (!window.confirm(`Hapus banner "${title}"?`)) event.preventDefault();
        }}
        className="text-sm font-medium text-red-700 transition hover:text-red-900 disabled:opacity-60"
      >
        {pending ? "Menghapus…" : "Hapus"}
      </button>
      {state.status === "error" ? (
        <p role="alert" className="mt-1 text-xs text-red-700">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

export function BannerOrderButtons({ items, index }: { items: BannerRow[]; index: number }) {
  const [state, action, pending] = useActionState(reorderBanners, IDLE_CONTENT_STATE);

  const swapped = (target: number): string => {
    const ids = items.map((item) => item.id);
    const from = ids[index];
    const to = ids[target];
    if (!from || !to) return ids.join(",");
    ids[index] = to;
    ids[target] = from;
    return ids.join(",");
  };

  const current = items[index];

  return (
    <div className="flex items-center gap-1">
      <form action={action}>
        <input type="hidden" name="order" value={swapped(Math.max(0, index - 1))} />
        <button
          type="submit"
          disabled={pending || index === 0}
          aria-label={`Naikkan ${current?.title ?? "banner"}`}
          data-testid={`banner-up-${current?.id ?? ""}`}
          className="rounded border border-neutral-300 px-2 py-0.5 text-xs text-neutral-700 hover:bg-neutral-100 disabled:opacity-40"
        >
          ↑
        </button>
      </form>
      <form action={action}>
        <input type="hidden" name="order" value={swapped(Math.min(items.length - 1, index + 1))} />
        <button
          type="submit"
          disabled={pending || index === items.length - 1}
          aria-label={`Turunkan ${current?.title ?? "banner"}`}
          data-testid={`banner-down-${current?.id ?? ""}`}
          className="rounded border border-neutral-300 px-2 py-0.5 text-xs text-neutral-700 hover:bg-neutral-100 disabled:opacity-40"
        >
          ↓
        </button>
      </form>
      {state.status === "error" ? (
        <p role="alert" className="text-xs text-red-700">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
