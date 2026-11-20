"use client";

import { useActionState, useState } from "react";

import { purgeProduct, restoreProduct } from "@/app/actions/products";
import { IDLE_TRASH_STATE, type TrashActionState } from "@/app/actions/product-state";

function Feedback({ state }: { state: TrashActionState }) {
  if (state.status !== "error") return null;
  return (
    <p
      role="alert"
      data-testid="trash-error"
      className="mt-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
    >
      {state.message}
    </p>
  );
}

export function RestoreProductForm({ id, name }: { id: string; name: string }) {
  const [state, formAction, pending] = useActionState(restoreProduct, IDLE_TRASH_STATE);

  return (
    <form action={formAction} data-testid={`restore-product-${id}`}>
      <input type="hidden" name="productId" value={id} />
      <button
        type="submit"
        disabled={pending}
        aria-label={`Pulihkan ${name}`}
        className="rounded border border-neutral-300 px-3 py-1 text-sm font-medium text-neutral-800 hover:bg-neutral-100 disabled:opacity-50"
      >
        {pending ? "Memulihkan…" : "Pulihkan"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

export function PurgeProductForm({ id, name }: { id: string; name: string }) {
  const [state, formAction, pending] = useActionState(purgeProduct, IDLE_TRASH_STATE);
  const [confirming, setConfirming] = useState(false);
  const [typedName, setTypedName] = useState("");

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        data-testid={`purge-product-${id}`}
        className="rounded border border-red-300 px-3 py-1 text-sm font-medium text-red-700 hover:bg-red-50"
      >
        Hapus permanen
      </button>
    );
  }

  return (
    <form action={formAction} data-testid={`purge-form-${id}`} className="space-y-2">
      <input type="hidden" name="productId" value={id} />
      <label htmlFor={`purge-name-${id}`} className="block text-xs text-neutral-600">
        Ketik <span className="font-mono font-semibold text-neutral-900">{name}</span> untuk
        mengonfirmasi.
      </label>
      <input
        id={`purge-name-${id}`}
        name="confirmName"
        value={typedName}
        onChange={(event) => setTypedName(event.target.value)}
        autoComplete="off"
        placeholder={name}
        className="w-full rounded border border-neutral-300 px-2 py-1 text-sm"
      />
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-red-600 px-3 py-1 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-40"
        >
          {pending ? "Menghapus…" : "Hapus permanen"}
        </button>
        <button
          type="button"
          onClick={() => {
            setConfirming(false);
            setTypedName("");
          }}
          className="rounded border border-neutral-300 px-3 py-1 text-sm text-neutral-700 hover:bg-neutral-100"
        >
          Batal
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}
