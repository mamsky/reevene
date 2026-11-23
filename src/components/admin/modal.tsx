"use client";

import { useEffect, useRef } from "react";

type Props = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  testId?: string;
  size?: "md" | "lg";
};

/**
 * Modal dialog built on <dialog> so focus trapping, Escape and the top layer
 * come from the platform instead of hand-rolled key handlers.
 */
export function Modal({ open, title, onClose, children, testId = "modal", size = "lg" }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (open && !node.open) {
      node.showModal();
    }
    if (!open && node.open) {
      node.close();
    }
  }, [open]);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const handleCancel = (event: Event) => {
      event.preventDefault();
      onClose();
    };
    node.addEventListener("cancel", handleCancel);
    return () => node.removeEventListener("cancel", handleCancel);
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={ref}
      data-testid={testId}
      aria-label={title}
      className={`m-auto w-[calc(100vw-2rem)] ${
        size === "lg" ? "max-w-3xl" : "max-w-lg"
      } rounded-xl border border-neutral-200 bg-white p-0 shadow-xl backdrop:bg-neutral-900/40`}
    >
      <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-3">
        <h2 className="text-base font-semibold text-neutral-900">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          data-testid="modal-close"
          className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
        >
          <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8}>
            <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <div className="max-h-[calc(100vh-8rem)] overflow-y-auto px-5 py-4">{children}</div>
    </dialog>
  );
}
