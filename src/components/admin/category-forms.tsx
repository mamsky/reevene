"use client";

import { useActionState } from "react";

import {
  createCategory,
  deleteCategory,
  updateCategory,
} from "@/app/actions/categories";
import {
  IDLE_CATEGORY_STATE,
  type CategoryActionState,
} from "@/app/actions/category-state";

function Feedback({ state }: { state: CategoryActionState }) {
  if (state.status === "idle") return null;

  return (
    <p
      role={state.status === "error" ? "alert" : "status"}
      data-testid={state.status === "error" ? "category-error" : "category-success"}
      className={`mt-2 text-sm ${
        state.status === "error" ? "text-red-700" : "text-emerald-700"
      }`}
    >
      {state.message}
    </p>
  );
}

export function CreateCategoryForm() {
  const [state, action, pending] = useActionState(createCategory, IDLE_CATEGORY_STATE);

  return (
    <form action={action} className="space-y-3" data-testid="create-category-form">
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem_auto] sm:items-start">
        <div>
          <label htmlFor="new-name" className="block text-sm font-medium text-neutral-700">
            Nama kategori
          </label>
          <input
            id="new-name"
            name="name"
            required
            maxLength={80}
            placeholder="Contoh: Pakaian"
            className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="new-sortOrder" className="block text-sm font-medium text-neutral-700">
            Urutan
          </label>
          <input
            id="new-sortOrder"
            name="sortOrder"
            type="number"
            min={0}
            max={9999}
            defaultValue={0}
            className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
          />
        </div>
        <div className="sm:pt-6">
          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-60"
          >
            {pending ? "Menyimpan…" : "Tambah"}
          </button>
        </div>
      </div>
      <div>
        <label htmlFor="new-description" className="block text-sm font-medium text-neutral-700">
          Deskripsi <span className="font-normal text-neutral-500">(opsional)</span>
        </label>
        <textarea
          id="new-description"
          name="description"
          rows={2}
          maxLength={500}
          placeholder="Deskripsi singkat kategori"
          className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
        />
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function EditCategoryForm({
  id,
  name,
  description,
  sortOrder,
}: {
  id: string;
  name: string;
  description: string;
  sortOrder: number;
}) {
  const [state, action, pending] = useActionState(updateCategory, IDLE_CATEGORY_STATE);

  return (
    <form action={action} className="space-y-3" data-testid="edit-category-form">
      <input type="hidden" name="id" value={id} />
      <div>
        <label htmlFor="edit-name" className="block text-sm font-medium text-neutral-700">
          Nama kategori
        </label>
        <input
          id="edit-name"
          name="name"
          required
          maxLength={80}
          defaultValue={name}
          className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
        />
      </div>
      <div>
        <label htmlFor="edit-description" className="block text-sm font-medium text-neutral-700">
          Deskripsi <span className="font-normal text-neutral-500">(opsional)</span>
        </label>
        <textarea
          id="edit-description"
          name="description"
          rows={3}
          maxLength={500}
          defaultValue={description}
          className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
        />
      </div>
      <div className="max-w-[10rem]">
        <label htmlFor="edit-sortOrder" className="block text-sm font-medium text-neutral-700">
          Urutan
        </label>
        <input
          id="edit-sortOrder"
          name="sortOrder"
          type="number"
          min={0}
          max={9999}
          defaultValue={sortOrder}
          className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
        />
      </div>
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-60"
      >
        {pending ? "Menyimpan…" : "Simpan"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

export function DeleteCategoryForm({
  id,
  name,
  productCount,
}: {
  id: string;
  name: string;
  productCount: number;
}) {
  const [state, action, pending] = useActionState(deleteCategory, IDLE_CATEGORY_STATE);

  return (
    <form action={action} data-testid={`delete-category-${id}`}>
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        onClick={(event) => {
          if (!window.confirm(`Hapus kategori "${name}"?`)) {
            event.preventDefault();
          }
        }}
        className="text-sm font-medium text-red-700 transition hover:text-red-900 disabled:opacity-60"
      >
        {pending ? "Menghapus…" : "Hapus"}
      </button>
      {state.status === "error" ? (
        <p role="alert" data-testid="delete-category-error" className="mt-1 text-xs text-red-700">
          {state.message}
        </p>
      ) : null}
      {state.status === "success" ? (
        <p role="status" className="mt-1 text-xs text-emerald-700">
          {state.message}
        </p>
      ) : null}
      {productCount > 0 ? (
        <p className="mt-1 text-xs text-neutral-500">{productCount} produk</p>
      ) : null}
    </form>
  );
}
