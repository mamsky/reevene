import type { Metadata } from "next";
import { asc } from "drizzle-orm";

import { DeleteSocialForm, SocialForm, SocialOrderButtons } from "@/components/admin/social-forms";
import { db } from "@/lib/db";
import { socialLinks } from "@/lib/db/schema";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Sosial",
  robots: { index: false, follow: false },
};

export default async function SosialPage() {
  await requireAdmin();

  const rows = await db
    .select()
    .from(socialLinks)
    .orderBy(asc(socialLinks.sortOrder), asc(socialLinks.label));

  const items = rows.map((row) => ({
    id: row.id,
    platform: row.platform,
    label: row.label,
    url: row.url,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-neutral-900">Sosial</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Tautan media sosial yang tampil di footer situs. Hanya tautan aktif yang ditampilkan.
        </p>
      </div>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-base font-semibold text-neutral-900">Tambah tautan</h2>
        <div className="mt-4">
          <SocialForm />
        </div>
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-base font-semibold text-neutral-900">Daftar tautan</h2>
        {items.length === 0 ? (
          <p data-testid="social-empty" className="mt-4 text-sm text-neutral-500">
            Belum ada tautan.
          </p>
        ) : (
          <ul data-testid="social-list" className="mt-4 space-y-4">
            {items.map((item, index) => (
              <li
                key={item.id}
                data-testid={`social-row-${item.id}`}
                className="rounded-md border border-neutral-200 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-neutral-900">
                      {item.platform} · {item.label}
                    </p>
                    <p className="break-all text-sm text-neutral-600">{item.url}</p>
                    <p className="mt-1 text-xs text-neutral-500">
                      Urutan {item.sortOrder} · {item.isActive ? "Aktif" : "Nonaktif"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <SocialOrderButtons items={items} index={index} />
                    <DeleteSocialForm id={item.id} label={item.label} />
                  </div>
                </div>
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm text-neutral-700">Ubah tautan</summary>
                  <div className="mt-3">
                    <SocialForm social={item} />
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
