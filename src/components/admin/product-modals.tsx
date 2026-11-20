"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { Modal } from "@/components/admin/modal";
import { ProductForm, type ProductFormProduct } from "@/components/admin/product-form";

type CategoryOption = { id: string; name: string };

type EditPayload = {
  product: ProductFormProduct;
  images: { id: string; storageKey: string; alt: string }[];
};

type Props = {
  categories: CategoryOption[];
  loadProduct: (id: string) => Promise<EditPayload | null>;
};

export function ProductModals({ categories, loadProduct }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<"closed" | "create" | "edit">("closed");
  const [editPayload, setEditPayload] = useState<EditPayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const close = useCallback(() => {
    setMode("closed");
    setEditPayload(null);
    setLoadError(null);
  }, []);

  const done = useCallback(() => {
    close();
    router.refresh();
  }, [close, router]);

  const openEdit = useCallback(
    async (productId: string) => {
      setLoadError(null);
      setEditPayload(null);
      setMode("edit");
      try {
        const payload = await loadProduct(productId);
        if (!payload) {
          setLoadError("Produk tidak ditemukan.");
          return;
        }
        setEditPayload(payload);
      } catch {
        setLoadError("Gagal memuat produk.");
      }
    },
    [loadProduct],
  );

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      const trigger = target?.closest<HTMLElement>("[data-edit-product]");
      if (!trigger) return;
      event.preventDefault();
      const productId = trigger.dataset.editProduct;
      if (productId) void openEdit(productId);
    }

    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, [openEdit]);

  return (
    <>
      <button
        type="button"
        onClick={() => setMode("create")}
        data-testid="open-create-product"
        className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-800"
      >
        Tambah produk
      </button>

      <Modal open={mode === "create"} title="Tambah produk" onClose={close} testId="product-modal">
        <ProductForm mode="create" categories={categories} onSuccess={done} />
      </Modal>

      <Modal open={mode === "edit"} title="Ubah produk" onClose={close} testId="product-modal">
        {editPayload ? (
          <ProductForm
            mode="edit"
            categories={categories}
            product={editPayload.product}
            images={editPayload.images}
            onSuccess={done}
          />
        ) : (
          <p data-testid="product-modal-status" className="text-sm text-neutral-600">
            {loadError ?? "Memuat produk…"}
          </p>
        )}
      </Modal>
    </>
  );
}
