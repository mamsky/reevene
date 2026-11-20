import type { Metadata } from "next";
import Link from "next/link";

import { EDITABLE_PAGE_SLUGS, PAGE_TITLES } from "@/app/actions/page-state";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Halaman",
  robots: { index: false, follow: false },
};

export default async function HalamanPage() {
  await requireAdmin();

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Halaman</h1>
        <p className="mt-1 text-sm text-neutral-600">Tiga halaman statis yang tampil di situs publik.</p>
      </div>

      <ul data-testid="page-list" className="divide-y divide-neutral-200 rounded-lg border border-neutral-200 bg-white">
        {EDITABLE_PAGE_SLUGS.map((slug) => (
          <li key={slug} data-testid={`page-row-${slug}`}>
            <Link
              href={`/admin/halaman/${slug}`}
              className="flex items-center justify-between px-4 py-3 text-sm hover:bg-neutral-50"
            >
              <span className="font-medium text-neutral-900">{PAGE_TITLES[slug]}</span>
              <span className="text-neutral-500">/{slug}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
