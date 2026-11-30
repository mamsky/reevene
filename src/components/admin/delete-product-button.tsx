"use client";

import { useActionState } from "react";

import { deleteProduct } from "@/app/actions/products";
import { IDLE_TRASH_STATE } from "@/app/actions/product-state";

export function DeleteProductButton({
  id,
  slug,
  name,
}: {
  id: string;
  slug: string;
  name: string;
}) {
  const [state, formAction, pending] = useActionState(deleteProduct, IDLE_TRASH_STATE);

  return (
    <form action={formAction} className="inline">
      <input type="hidden" name="productId" value={id} />
      <button
        type="submit"
        disabled={pending}
        onClick={(event) => {
          if (!window.confirm(`Pindahkan "${name}" ke sampah?`)) {
            event.preventDefault();
          }
        }}
        aria-label={`Hapus ${name}`}
        data-testid={`delete-product-${slug}`}
        className="rounded border border-red-200 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
      >
        {pending ? "…" : "Hapus"}
      </button>
      {state.status === "error" ? (
        <span role="alert" className="ml-1 text-[11px] text-red-700">
          {state.message}
        </span>
      ) : null}
    </form>
  );
}
