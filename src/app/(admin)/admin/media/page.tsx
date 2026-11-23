import type { Metadata } from "next";

import { MediaCard } from "@/components/admin/media-grid";
import { formatBytes, loadMediaLibrary } from "@/lib/media-library";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Media",
  robots: { index: false, follow: false },
};

type SearchParams = { filter?: string };

export default async function MediaPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();

  const [library, params] = await Promise.all([
    loadMediaLibrary(),
    searchParams,
  ]);

  const orphansOnly = params.filter === "orphan";
  const visible = orphansOnly
    ? library.entries.filter((entry) => entry.usage === null)
    : library.entries;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Media</h1>
        <p className="mt-2 text-sm text-neutral-600">
          {library.entries.length} berkas · {formatBytes(library.totalBytes)} ·{" "}
          {library.orphanCount} tidak dipakai.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <a
          href="/admin/media"
          data-testid="filter-all"
          aria-current={orphansOnly ? undefined : "page"}
          className={
            orphansOnly
              ? "rounded border border-neutral-300 px-3 py-1 text-neutral-700"
              : "rounded bg-neutral-900 px-3 py-1 font-medium text-white"
          }
        >
          Semua
        </a>
        <a
          href="/admin/media?filter=orphan"
          data-testid="filter-orphan"
          aria-current={orphansOnly ? "page" : undefined}
          className={
            orphansOnly
              ? "rounded bg-neutral-900 px-3 py-1 font-medium text-white"
              : "rounded border border-neutral-300 px-3 py-1 text-neutral-700"
          }
        >
          Tidak dipakai ({library.orphanCount})
        </a>
      </div>

      {visible.length === 0 ? (
        <p
          data-testid="media-empty"
          className="rounded-lg border border-dashed border-neutral-300 bg-white p-8 text-center text-sm text-neutral-600"
        >
          {orphansOnly
            ? "Semua berkas sedang dipakai."
            : "Belum ada berkas media. Unggah gambar lewat produk atau banner."}
        </p>
      ) : (
        <ul
          data-testid="media-grid"
          className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
        >
          {visible.map((entry) => (
            <MediaCard
              key={entry.key}
              storageKey={entry.key}
              thumbnailKey={entry.thumbnailKey}
              width={entry.width}
              height={entry.height}
              sizeLabel={formatBytes(entry.bytes)}
              usageLabel={entry.usage?.label ?? null}
              usageHref={entry.usage?.href}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
