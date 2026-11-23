"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { deleteMediaEntry } from "@/app/actions/media";
import { IDLE_MEDIA_STATE } from "@/app/actions/media-state";

type MediaCardProps = {
  storageKey: string;
  thumbnailKey: string;
  width: number;
  height: number;
  sizeLabel: string;
  usageLabel: string | null;
  usageHref?: string;
};

export function MediaCard({
  storageKey,
  thumbnailKey,
  width,
  height,
  sizeLabel,
  usageLabel,
  usageHref,
}: MediaCardProps) {
  const [state, formAction, pending] = useActionState(
    deleteMediaEntry,
    IDLE_MEDIA_STATE,
  );
  const [copied, setCopied] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (state.status !== "deleted") return;
    setDeleted(true);
    router.refresh();
  }, [state, router]);

  async function copyKey() {
    try {
      await navigator.clipboard.writeText(storageKey);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  if (deleted) {
    return null;
  }

  return (
    <li
      data-testid={`media-card-${storageKey}`}
      className="overflow-hidden rounded-lg border border-neutral-200 bg-white"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/media/${thumbnailKey}`}
        alt={storageKey}
        width={width}
        height={height}
        loading="lazy"
        className="aspect-4/3 w-full bg-neutral-100 object-cover"
      />
      <div className="space-y-2 p-3">
        <p className="break-all font-mono text-xs text-neutral-700">
          {storageKey}
        </p>
        <p className="text-xs text-neutral-500">
          {width}×{height} · {sizeLabel}
        </p>
        {usageLabel ? (
          <p
            data-testid="media-usage"
            className="text-xs font-medium text-neutral-700"
          >
            Dipakai:{" "}
            {usageHref ? (
              <a href={usageHref} className="underline">
                {usageLabel}
              </a>
            ) : (
              usageLabel
            )}
          </p>
        ) : (
          <p data-testid="media-orphan" className="text-xs font-medium text-amber-700">
            Tidak dipakai
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={copyKey}
            data-testid={`copy-key-${storageKey}`}
            className="rounded border border-neutral-300 px-2 py-1 text-xs text-neutral-700 hover:bg-neutral-50"
          >
            {copied ? "Tersalin" : "Salin kunci"}
          </button>
          <form action={formAction}>
            <input type="hidden" name="key" value={storageKey} />
            <button
              type="submit"
              disabled={pending}
              data-testid={`delete-media-${storageKey}`}
              className="rounded border border-red-200 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
            >
              {pending ? "Menghapus…" : "Hapus"}
            </button>
          </form>
        </div>
        {state.status === "error" ? (
          <p role="alert" data-testid="media-error" className="text-xs text-red-700">
            {state.message}
          </p>
        ) : null}
      </div>
    </li>
  );
}
