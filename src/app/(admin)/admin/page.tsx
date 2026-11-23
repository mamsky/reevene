import type { Metadata, Route } from "next";
import Link from "next/link";
import { and, asc, count, desc, eq, gt, isNull, sum } from "drizzle-orm";

import { db } from "@/lib/db";
import { auditLog, categories, products } from "@/lib/db/schema";
import { formatDateTimeId } from "@/lib/format";
import { formatBytes, loadMediaLibrary } from "@/lib/media-library";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Dasbor",
  robots: { index: false, follow: false },
};

function StatCard({
  label,
  value,
  hint,
  href,
  testId,
}: {
  label: string;
  value: string;
  hint?: string;
  href?: Route;
  testId: string;
}) {
  const body = (
    <>
      <p className="text-sm text-neutral-600">{label}</p>
      <p
        data-testid={testId}
        className="mt-1 text-2xl font-semibold text-neutral-900"
      >
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-neutral-500">{hint}</p> : null}
    </>
  );

  const className =
    "block rounded-lg border border-neutral-200 bg-white p-4" +
    (href ? " transition hover:border-neutral-400" : "");

  return href ? (
    <Link href={href} className={className}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

export default async function AdminDashboardPage() {
  const session = await requireAdmin();

  const activeFilter = and(
    eq(products.isActive, true),
    isNull(products.deletedAt),
  );

  const [
    activeRows,
    soldOutRows,
    categoryRows,
    stockRows,
    recentProducts,
    lowStock,
    recentAudit,
    library,
  ] = await Promise.all([
    db.select({ value: count() }).from(products).where(activeFilter),
    db
      .select({ value: count() })
      .from(products)
      .where(and(activeFilter, eq(products.stock, 0))),
    db.select({ value: count() }).from(categories),
    db.select({ value: sum(products.stock) }).from(products).where(activeFilter),
    db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        updatedAt: products.updatedAt,
      })
      .from(products)
      .where(isNull(products.deletedAt))
      .orderBy(desc(products.updatedAt))
      .limit(5),
    db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        stock: products.stock,
      })
      .from(products)
      .where(and(activeFilter, gt(products.stock, 0)))
      .orderBy(asc(products.stock), asc(products.name))
      .limit(5),
    db
      .select({
        id: auditLog.id,
        action: auditLog.action,
        entityType: auditLog.entityType,
        actorEmail: auditLog.actorEmail,
        createdAt: auditLog.createdAt,
      })
      .from(auditLog)
      .orderBy(desc(auditLog.createdAt))
      .limit(10),
    loadMediaLibrary(),
  ]);

  const activeCount = activeRows[0]?.value ?? 0;
  const soldOutCount = soldOutRows[0]?.value ?? 0;
  const categoryCount = categoryRows[0]?.value ?? 0;
  const totalStock = Number(stockRows[0]?.value ?? 0);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Dasbor</h1>
        <p className="mt-2 text-sm text-neutral-600">
          Masuk sebagai {session.user.email}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          testId="stat-active-products"
          label="Produk aktif"
          value={String(activeCount)}
          hint={`${totalStock} unit stok`}
          href="/admin/produk?status=aktif"
        />
        <StatCard
          testId="stat-sold-out"
          label="Produk habis"
          value={String(soldOutCount)}
          hint="Stok 0, masih tampil di katalog"
          href="/admin/produk?status=habis"
        />
        <StatCard
          testId="stat-categories"
          label="Kategori"
          value={String(categoryCount)}
          href="/admin/kategori"
        />
        <StatCard
          testId="stat-media"
          label="Berkas media"
          value={String(library.entries.length)}
          hint={`${formatBytes(library.totalBytes)} · ${library.orphanCount} tidak dipakai`}
          href="/admin/media"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-neutral-200 bg-white">
          <h2 className="border-b border-neutral-200 px-4 py-3 text-sm font-semibold text-neutral-900">
            Terakhir diperbarui
          </h2>
          {recentProducts.length === 0 ? (
            <p className="px-4 py-6 text-sm text-neutral-600">
              Belum ada produk.
            </p>
          ) : (
            <ul
              data-testid="recent-products"
              className="divide-y divide-neutral-100"
            >
              {recentProducts.map((row) => (
                <li
                  key={row.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <Link
                    href={`/admin/produk?q=${encodeURIComponent(row.slug)}`}
                    className="truncate text-sm font-medium text-neutral-900 underline-offset-2 hover:underline"
                  >
                    {row.name}
                  </Link>
                  <span className="shrink-0 text-xs text-neutral-500">
                    {formatDateTimeId(row.updatedAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-lg border border-neutral-200 bg-white">
          <h2 className="border-b border-neutral-200 px-4 py-3 text-sm font-semibold text-neutral-900">
            Stok paling sedikit
          </h2>
          {lowStock.length === 0 ? (
            <p className="px-4 py-6 text-sm text-neutral-600">
              Tidak ada produk aktif yang berstok.
            </p>
          ) : (
            <ul data-testid="low-stock" className="divide-y divide-neutral-100">
              {lowStock.map((row) => (
                <li
                  key={row.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <Link
                    href={`/admin/produk?q=${encodeURIComponent(row.slug)}`}
                    className="truncate text-sm font-medium text-neutral-900 underline-offset-2 hover:underline"
                  >
                    {row.name}
                  </Link>
                  <span className="shrink-0 rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                    {row.stock} unit
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="rounded-lg border border-neutral-200 bg-white">
        <h2 className="border-b border-neutral-200 px-4 py-3 text-sm font-semibold text-neutral-900">
          Aktivitas terakhir
        </h2>
        {recentAudit.length === 0 ? (
          <p className="px-4 py-6 text-sm text-neutral-600">
            Belum ada aktivitas.
          </p>
        ) : (
          <ul data-testid="recent-audit" className="divide-y divide-neutral-100">
            {recentAudit.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm"
              >
                <span className="font-mono text-xs text-neutral-700">
                  {row.action}
                </span>
                <span className="text-neutral-500">{row.entityType}</span>
                <span className="ml-auto text-xs text-neutral-500">
                  {row.actorEmail ?? "—"} · {formatDateTimeId(row.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="border-t border-neutral-200 px-4 py-2 text-right">
          <Link href="/admin/audit" className="text-xs font-medium underline">
            Lihat semua
          </Link>
        </div>
      </section>
    </div>
  );
}
