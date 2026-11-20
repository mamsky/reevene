"use client";

import { useActionState } from "react";

import { createSocial, deleteSocial, reorderSocials, updateSocial } from "@/app/actions/socials";
import {
  IDLE_CONTENT_STATE,
  type ContentActionState,
  type ContentFieldKey,
} from "@/app/actions/content-state";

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

export type SocialRow = {
  id: string;
  platform: string;
  label: string;
  url: string;
  sortOrder: number;
  isActive: boolean;
};

export function SocialForm({ social }: { social?: SocialRow }) {
  const editing = Boolean(social);
  const [state, action, pending] = useActionState(
    editing ? updateSocial : createSocial,
    IDLE_CONTENT_STATE,
  );

  return (
    <form action={action} className="space-y-3" data-testid="social-form">
      {social ? <input type="hidden" name="id" value={social.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="social-platform" className={labelClass}>
            Platform
          </label>
          <input
            id="social-platform"
            name="platform"
            required
            maxLength={50}
            defaultValue={social?.platform ?? ""}
            placeholder="Instagram"
            className={inputClass}
          />
          <FieldError state={state} field="platform" />
        </div>
        <div>
          <label htmlFor="social-label" className={labelClass}>
            Label
          </label>
          <input
            id="social-label"
            name="label"
            required
            maxLength={60}
            defaultValue={social?.label ?? ""}
            placeholder="@reevene"
            className={inputClass}
          />
          <FieldError state={state} field="label" />
        </div>
      </div>
      <div>
        <label htmlFor="social-url" className={labelClass}>
          URL
        </label>
        <input
          id="social-url"
          name="url"
          required
          maxLength={500}
          defaultValue={social?.url ?? ""}
          placeholder="https://instagram.com/reevene"
          className={inputClass}
        />
        <p className="mt-1 text-xs text-neutral-500">Harus diawali https://</p>
        <FieldError state={state} field="url" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="social-sortOrder" className={labelClass}>
            Urutan
          </label>
          <input
            id="social-sortOrder"
            name="sortOrder"
            type="number"
            min={0}
            max={9999}
            defaultValue={social?.sortOrder ?? 0}
            className={inputClass}
          />
          <FieldError state={state} field="sortOrder" />
        </div>
        <div className="sm:pt-6">
          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={social?.isActive ?? true}
              className="size-4 rounded border-neutral-300"
            />
            Tampilkan di situs
          </label>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-60"
        >
          {pending ? "Menyimpan…" : editing ? "Simpan" : "Tambah tautan"}
        </button>
        {state.status === "success" ? (
          <p role="status" data-testid="social-success" className="text-sm text-emerald-700">
            {state.message}
          </p>
        ) : null}
        {state.status === "error" ? (
          <p role="alert" data-testid="social-error" className="text-sm text-red-700">
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}

export function DeleteSocialForm({ id, label }: { id: string; label: string }) {
  const [state, action, pending] = useActionState(deleteSocial, IDLE_CONTENT_STATE);

  return (
    <form action={action} data-testid={`delete-social-${id}`}>
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        onClick={(event) => {
          if (!window.confirm(`Hapus tautan "${label}"?`)) event.preventDefault();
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

export function SocialOrderButtons({ items, index }: { items: SocialRow[]; index: number }) {
  const [state, action, pending] = useActionState(reorderSocials, IDLE_CONTENT_STATE);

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
          aria-label={`Naikkan ${current?.label ?? "tautan"}`}
          data-testid={`social-up-${current?.id ?? ""}`}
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
          aria-label={`Turunkan ${current?.label ?? "tautan"}`}
          data-testid={`social-down-${current?.id ?? ""}`}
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
