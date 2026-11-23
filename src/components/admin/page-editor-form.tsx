"use client";

import dynamic from "next/dynamic";
import { useActionState, useEffect, useState, useTransition } from "react";

import { previewPageHtml, updatePage } from "@/app/actions/pages";
import { IDLE_PAGE_STATE, type PageActionState } from "@/app/actions/page-state";

const RichTextEditor = dynamic(() => import("@/components/admin/rich-text-editor"), {
  ssr: false,
  loading: () => <p className="rounded border border-neutral-300 px-3 py-8 text-sm text-neutral-500">Memuat editor…</p>,
});

type Props = {
  slug: string;
  title: string;
  bodyHtml: string;
};

function Feedback({ state }: { state: PageActionState }) {
  if (state.status === "idle") {
    return null;
  }

  const isError = state.status === "error";

  return (
    <p
      role={isError ? "alert" : "status"}
      data-testid={isError ? "page-error" : "page-success"}
      className={
        isError
          ? "rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          : "rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
      }
    >
      {state.message}
    </p>
  );
}

export function PageEditorForm({ slug, title, bodyHtml }: Props) {
  const [state, formAction, pending] = useActionState(updatePage, IDLE_PAGE_STATE);
  const [tab, setTab] = useState<"tulis" | "pratinjau">("tulis");
  const [body, setBody] = useState(bodyHtml);
  const [preview, setPreview] = useState("");
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isPreviewing, startPreview] = useTransition();

  useEffect(() => {
    if (tab !== "pratinjau") {
      return;
    }

    let cancelled = false;

    startPreview(async () => {
      try {
        const html = await previewPageHtml(body);

        if (!cancelled) {
          setPreview(html);
          setPreviewError(null);
        }
      } catch {
        if (!cancelled) {
          setPreviewError("Pratinjau gagal dimuat. Coba lagi.");
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [tab, body]);

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;

  return (
    <form action={formAction} className="space-y-6" data-testid="page-editor-form">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="bodyHtml" value={body} />

      <Feedback state={state} />

      <div>
        <label htmlFor="page-title" className="block text-sm font-medium text-neutral-900">
          Judul
        </label>
        <input
          id="page-title"
          name="title"
          type="text"
          defaultValue={title}
          required
          maxLength={120}
          placeholder="Contoh: Tentang Kami"
          className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
        />
        {fieldErrors?.title ? (
          <p data-testid="error-title" role="alert" className="mt-1 text-sm text-red-700">
            {fieldErrors.title}
          </p>
        ) : null}
      </div>

      <div>
        <div className="flex items-center justify-between">
          <span className="block text-sm font-medium text-neutral-900">Isi halaman</span>
          <div role="tablist" aria-label="Mode editor" className="flex gap-1">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "tulis"}
              data-testid="page-tab-tulis"
              onClick={() => setTab("tulis")}
              className={
                tab === "tulis"
                  ? "rounded bg-neutral-900 px-3 py-1 text-xs font-medium text-white"
                  : "rounded border border-neutral-300 px-3 py-1 text-xs font-medium text-neutral-700"
              }
            >
              Tulis
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "pratinjau"}
              data-testid="page-tab-pratinjau"
              onClick={() => setTab("pratinjau")}
              className={
                tab === "pratinjau"
                  ? "rounded bg-neutral-900 px-3 py-1 text-xs font-medium text-white"
                  : "rounded border border-neutral-300 px-3 py-1 text-xs font-medium text-neutral-700"
              }
            >
              Pratinjau
            </button>
          </div>
        </div>

        <div className={tab === "tulis" ? "mt-1" : "mt-1 hidden"} data-testid="page-editor-wrap">
          <RichTextEditor data={bodyHtml} onChange={setBody} />
          <p data-testid="page-char-count" className="mt-1 text-xs text-neutral-500">
            {body.length}/50000 karakter
          </p>
        </div>

        {tab === "pratinjau" ? (
          <div
            data-testid="page-preview"
            className="mt-1 min-h-[20rem] rounded border border-neutral-300 bg-white px-4 py-3 text-sm"
          >
            {previewError ? (
              <p role="alert" className="text-red-700">
                {previewError}
              </p>
            ) : isPreviewing && !preview ? (
              <p className="text-neutral-500">Memuat pratinjau…</p>
            ) : (
              <div className="markdown-body" dangerouslySetInnerHTML={{ __html: preview }} />
            )}
          </div>
        ) : null}

        {fieldErrors?.bodyHtml ? (
          <p data-testid="error-bodyHtml" role="alert" className="mt-1 text-sm text-red-700">
            {fieldErrors.bodyHtml}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={pending}
        data-testid="page-submit"
        className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {pending ? "Menyimpan…" : "Simpan"}
      </button>
    </form>
  );
}
