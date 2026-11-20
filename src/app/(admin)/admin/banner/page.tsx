import type { Metadata } from "next";
import { asc, sql } from "drizzle-orm";

import { BannerForm, BannerOrderButtons, DeleteBannerForm } from "@/components/admin/banner-forms";
import { db } from "@/lib/db";
import { banners } from "@/lib/db/schema";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Banner",
  robots: { index: false, follow: false },
};

export default async function BannerPage() {
  await requireAdmin();

  const rows = await db
    .select()
    .from(banners)
    .orderBy(asc(banners.sortOrder), sql`${banners.createdAt} asc`);

  const items = rows.map((row) => ({
    id: row.id,
    title: row.title,
    subtitle: row.subtitle,
    imageKey: row.imageKey,
    ctaLabel: row.ctaLabel,
    ctaHref: row.ctaHref,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-neutral-900">Banner</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Banner tampil di beranda sesuai urutan. Hanya banner aktif yang ditampilkan.
        </p>
      </div>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-base font-semibold text-neutral-900">Tambah banner</h2>
        <div className="mt-4">
          <BannerForm />
        </div>
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-base font-semibold text-neutral-900">Daftar banner</h2>
        {items.length === 0 ? (
          <p data-testid="banner-empty" className="mt-4 text-sm text-neutral-500">
            Belum ada banner.
          </p>
        ) : (
          <ul data-testid="banner-list" className="mt-4 space-y-4">
            {items.map((item, index) => (
              <li
                key={item.id}
                data-testid={`banner-row-${item.id}`}
                className="rounded-md border border-neutral-200 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-neutral-900">{item.title}</p>
                    {item.subtitle ? (
                      <p className="text-sm text-neutral-600">{item.subtitle}</p>
                    ) : null}
                    <p className="mt-1 text-xs text-neutral-500">
                      Urutan {item.sortOrder} · {item.isActive ? "Aktif" : "Nonaktif"}
                      {item.imageKey ? " · ada gambar" : " · tanpa gambar"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <BannerOrderButtons items={items} index={index} />
                    <DeleteBannerForm id={item.id} title={item.title} />
                  </div>
                </div>
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm text-neutral-700">Ubah banner</summary>
                  <div className="mt-3">
                    <BannerForm banner={item} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
