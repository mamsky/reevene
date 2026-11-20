"use client";

import { usePathname } from "next/navigation";

const LABELS: Record<string, string> = {
  admin: "Dasbor",
  produk: "Produk",
  baru: "Baru",
  kategori: "Kategori",
  sampah: "Sampah",
  banner: "Banner",
  halaman: "Halaman",
  tentang: "Tentang",
  "cara-pesan": "Cara Pesan",
  kontak: "Kontak",
  "langkah-pesan": "Langkah Pesan",
  sosial: "Sosial",
  media: "Media",
  pengaturan: "Pengaturan",
  audit: "Audit",
  akun: "Akun",
};

function labelFor(segment: string): string {
  return LABELS[segment] ?? segment;
}

export function Breadcrumbs() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);

  if (segments.length <= 1) {
    return null;
  }

  return (
    <nav aria-label="Breadcrumb" className="border-b border-neutral-200 bg-white px-4 py-2 lg:px-8">
      <ol className="flex flex-wrap items-center gap-1 text-xs text-neutral-500">
        <li>
          <span aria-current={segments.length === 1 ? "page" : undefined}>Dasbor</span>
        </li>
        {segments.slice(1).map((segment, index) => {
          const isLast = index === segments.length - 2;

          return (
            <li key={`${segment}-${index}`} className="flex items-center gap-1">
              <span aria-hidden="true">/</span>
              <span
                aria-current={isLast ? "page" : undefined}
                className={isLast ? "font-medium text-neutral-900" : undefined}
              >
                {labelFor(segment)}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
