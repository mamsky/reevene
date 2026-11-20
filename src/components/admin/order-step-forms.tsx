"use client";

import { useActionState } from "react";

import {
  createStep,
  deleteStep,
  reorderSteps,
  updateStep,
} from "@/app/actions/order-steps";
import {
  IDLE_ORDER_STEP_STATE,
  type OrderStepActionState,
  type OrderStepFieldKey,
} from "@/app/actions/order-step-state";

const inputClass =
  "mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none";
const labelClass = "block text-sm font-medium text-neutral-700";

function FieldError({ state, field }: { state: OrderStepActionState; field: OrderStepFieldKey }) {
  if (state.status !== "error") return null;
  const message = state.fieldErrors?.[field];
  if (!message) return null;
  return (
    <p role="alert" data-testid={`error-${field}`} className="mt-1 text-xs text-red-700">
      {message}
    </p>
  );
}

export type OrderStepRow = {
  id: string;
  title: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
};

function StepFields({ step, state }: { step?: OrderStepRow; state: OrderStepActionState }) {
  return (
    <>
      <div>
        <label htmlFor={step ? `step-title-${step.id}` : "step-title"} className={labelClass}>
          Judul langkah
        </label>
        <input
          id={step ? `step-title-${step.id}` : "step-title"}
          name="title"
          required
          maxLength={120}
          defaultValue={step?.title ?? ""}
          placeholder="Contoh: Pilih produk"
          className={inputClass}
        />
        <FieldError state={state} field="title" />
      </div>
      <div>
        <label
          htmlFor={step ? `step-description-${step.id}` : "step-description"}
          className={labelClass}
        >
          Deskripsi
        </label>
        <textarea
          id={step ? `step-description-${step.id}` : "step-description"}
          name="description"
          required
          rows={2}
          maxLength={1000}
          defaultValue={step?.description ?? ""}
          placeholder="Buka katalog, pilih produk yang diinginkan, lalu klik tombol pesan."
          className={inputClass}
        />
        <FieldError state={state} field="description" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor={step ? `step-sortOrder-${step.id}` : "step-sortOrder"}
            className={labelClass}
          >
            Urutan
          </label>
          <input
            id={step ? `step-sortOrder-${step.id}` : "step-sortOrder"}
            name="sortOrder"
            type="number"
            min={0}
            max={9999}
            defaultValue={step?.sortOrder ?? 0}
            className={inputClass}
          />
          <FieldError state={state} field="sortOrder" />
        </div>
        <div className="sm:pt-6">
          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={step?.isActive ?? true}
              className="size-4 rounded border-neutral-300"
            />
            Tampilkan di halaman Cara Pesan
          </label>
        </div>
      </div>
    </>
  );
}

export function CreateStepForm() {
  const [state, action, pending] = useActionState(createStep, IDLE_ORDER_STEP_STATE);

  return (
    <form action={action} className="space-y-3" data-testid="create-step-form">
      <StepFields state={state} />
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-60"
        >
          {pending ? "Menyimpan…" : "Tambah langkah"}
        </button>
        {state.status === "success" ? (
          <p role="status" data-testid="step-success" className="text-sm text-emerald-700">
            {state.message}
          </p>
        ) : null}
        {state.status === "error" ? (
          <p role="alert" data-testid="step-error" className="text-sm text-red-700">
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}

export function EditStepForm({ step }: { step: OrderStepRow }) {
  const [state, action, pending] = useActionState(updateStep, IDLE_ORDER_STEP_STATE);

  return (
    <form action={action} className="space-y-3" data-testid={`edit-step-form-${step.id}`}>
      <input type="hidden" name="id" value={step.id} />
      <StepFields step={step} state={state} />
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-60"
        >
          {pending ? "Menyimpan…" : "Simpan"}
        </button>
        {state.status === "success" ? (
          <p role="status" data-testid={`step-success-${step.id}`} className="text-sm text-emerald-700">
            {state.message}
          </p>
        ) : null}
        {state.status === "error" ? (
          <p role="alert" data-testid={`step-error-${step.id}`} className="text-sm text-red-700">
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}

export function DeleteStepForm({ id, title }: { id: string; title: string }) {
  const [state, action, pending] = useActionState(deleteStep, IDLE_ORDER_STEP_STATE);

  return (
    <form action={action} data-testid={`delete-step-${id}`}>
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        onClick={(event) => {
          if (!window.confirm(`Hapus langkah "${title}"?`)) event.preventDefault();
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

export function StepOrderButtons({ items, index }: { items: OrderStepRow[]; index: number }) {
  const [state, action, pending] = useActionState(reorderSteps, IDLE_ORDER_STEP_STATE);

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
          aria-label={`Naikkan ${current?.title ?? "langkah"}`}
          data-testid={`step-up-${current?.id ?? ""}`}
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
          aria-label={`Turunkan ${current?.title ?? "langkah"}`}
          data-testid={`step-down-${current?.id ?? ""}`}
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
