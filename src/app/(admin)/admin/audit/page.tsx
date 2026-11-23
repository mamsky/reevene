import type { Metadata, Route } from "next";
import Link from "next/link";
import { and, count, desc, eq, like, type SQL } from "drizzle-orm";

import { db } from "@/lib/db";
import { auditLog } from "@/lib/db/schema";
import { formatDateTimeId } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Audit" };

const PAGE_SIZE = 50;

type SearchParams = {
  aksi?: string;
  entitas?: string;
  halaman?: string;
};

function buildQuery(base: SearchParams, patch: SearchParams): Route {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...base, ...patch })) {
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `/admin/audit?${query}` : "/admin/audit";
}

function parsePage(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? "1", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const params = await searchParams;

  const aksi = params.aksi?.trim() ?? "";
  const entitas = params.entitas?.trim() ?? "";
  const page = parsePage(params.halaman);

  const filters: SQL[] = [];
  if (aksi) filters.push(like(auditLog.action, `%${aksi}%`));
  if (entitas) filters.push(eq(auditLog.entityType, entitas));
  const where = filters.length > 0 ? and(...filters) : undefined;

  const [rows, totals, actions, entities] = await Promise.all([
    db
      .select()
      .from(auditLog)
      .where(where)
      .orderBy(desc(auditLog.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ value: count() }).from(auditLog).where(where),
    db
      .selectDistinct({ value: auditLog.action })
      .from(auditLog)
      .orderBy(auditLog.action),
    db
      .selectDistinct({ value: auditLog.entityType })
      .from(auditLog)
      .orderBy(auditLog.entityType),
  ]);

  const total = totals[0]?.value ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const queryBase: SearchParams = {
    aksi: aksi || undefined,
    entitas: entitas || undefined,
  };
  const filtered = Boolean(aksi || entitas);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-neutral-900">Audit</h1>
        <p className="mt-1 text-sm text-neutral-600">
          {total === 0
            ? "Belum ada aktivitas tercatat."
            : `${total} aktivitas tercatat, terbaru lebih dulu.`}
        </p>
      </header>

      <form
        method="get"
        data-testid="audit-filters"
        className="flex flex-wrap items-end gap-3 rounded border border-neutral-200 bg-white p-4"
      >
        <div className="min-w-40 flex-1">
          <label
            htmlFor="audit-aksi"
            className="block text-xs font-medium text-neutral-700"
          >
            Aksi
          </label>
          <input
            id="audit-aksi"
            name="aksi"
            defaultValue={aksi}
            placeholder="mis. product."
            className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="min-w-40 flex-1">
          <label
            htmlFor="audit-entitas"
            className="block text-xs font-medium text-neutral-700"
          >
            Entitas
          </label>
          <select
            id="audit-entitas"
            name="entitas"
            defaultValue={entitas}
            className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
          >
            <option value="">Semua entitas</option>
            {entities.map((row) => (
              <option key={row.value} value={row.value}>
                {row.value}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          data-testid="audit-submit"
          className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
        >
          Saring
        </button>
        {filtered ? (
          <Link
            href="/admin/audit"
            data-testid="audit-reset"
            className="rounded border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
          >
            Reset
          </Link>
        ) : null}
      </form>

      {rows.length === 0 ? (
        <p
          data-testid="audit-empty"
          className="rounded border border-dashed border-neutral-300 px-4 py-10 text-center text-sm text-neutral-500"
        >
          {filtered
            ? "Tidak ada aktivitas yang cocok dengan saringan."
            : "Audit log kosong."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded border border-neutral-200 bg-white">
          <table data-testid="audit-table" className="w-full text-left text-sm">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-xs tracking-wide text-neutral-500 uppercase">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Waktu
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Aksi
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Entitas
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Pelaku
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  IP
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {rows.map((row) => (
                <tr key={row.id} data-testid="audit-row">
                  <td className="px-4 py-3 whitespace-nowrap text-neutral-600">
                    {formatDateTimeId(row.createdAt)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-neutral-900">
                    {row.action}
                  </td>
                  <td className="px-4 py-3 text-neutral-700">
                    {row.entityType}
                    {row.entityId ? (
                      <span className="ml-1 font-mono text-xs text-neutral-400">
                        {row.entityId.slice(0, 8)}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-neutral-700">
                    {row.actorEmail ?? "—"}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-neutral-500">
                    {row.ipAddress ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pageCount > 1 ? (
        <nav
          aria-label="Navigasi halaman"
          data-testid="audit-pagination"
          className="flex items-center justify-between gap-4 border-t border-neutral-200 pt-4"
        >
          {page > 1 ? (
            <Link
              href={buildQuery(queryBase, { halaman: String(page - 1) })}
              rel="prev"
              className="rounded border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50"
            >
              Sebelumnya
            </Link>
          ) : (
            <span className="rounded border border-neutral-200 px-3 py-1.5 text-sm text-neutral-400">
              Sebelumnya
            </span>
          )}
          <p className="text-sm text-neutral-600">
            Halaman {page} dari {pageCount}
          </p>
          {page < pageCount ? (
            <Link
              href={buildQuery(queryBase, { halaman: String(page + 1) })}
              rel="next"
              data-testid="audit-next"
              className="rounded border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50"
            >
              Berikutnya
            </Link>
          ) : (
            <span className="rounded border border-neutral-200 px-3 py-1.5 text-sm text-neutral-400">
              Berikutnya
            </span>
          )}
        </nav>
      ) : null}

      {actions.length > 0 ? (
        <section>
          <h2 className="text-sm font-semibold text-neutral-900">
            Aksi yang pernah tercatat
          </h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {actions.map((row) => (
              <li key={row.value}>
                <Link
                  href={buildQuery({ entitas: entitas || undefined }, { aksi: row.value })}
                  className="inline-flex rounded-full border border-neutral-200 px-2.5 py-1 font-mono text-xs text-neutral-700 hover:bg-neutral-100"
                >
                  {row.value}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
