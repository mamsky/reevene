import type { Route } from "next";

export type NavLink = {
  label: string;
  href: Route;
  exact?: boolean;
  prefix?: string;
  superAdminOnly?: boolean;
};

export type NavSection = { title: string; links: NavLink[] };

export const ADMIN_NAV: NavSection[] = [
  { title: "Dasbor", links: [{ label: "Dasbor", href: "/admin", exact: true }] },
  {
    title: "Katalog",
    links: [
      { label: "Produk", href: "/admin/produk", prefix: "/admin/produk" },
      { label: "Kategori", href: "/admin/kategori", prefix: "/admin/kategori" },
      { label: "Sampah", href: "/admin/sampah", prefix: "/admin/sampah" },
    ],
  },
  {
    title: "Konten",
    links: [
      { label: "Banner", href: "/admin/banner", prefix: "/admin/banner" },
      {
        label: "Halaman",
        href: "/admin/halaman",
        prefix: "/admin/halaman",
      },
      {
        label: "Langkah Pesan",
        href: "/admin/langkah-pesan",
        prefix: "/admin/langkah-pesan",
      },
      { label: "Sosial", href: "/admin/sosial", prefix: "/admin/sosial" },
      { label: "Media", href: "/admin/media", prefix: "/admin/media" },
    ],
  },
  {
    title: "Sistem",
    links: [
      {
        label: "Pengaturan",
        href: "/admin/pengaturan",
        prefix: "/admin/pengaturan",
      },
      { label: "Audit", href: "/admin/audit", prefix: "/admin/audit" },
      {
        label: "Pengguna",
        href: "/admin/pengguna",
        prefix: "/admin/pengguna",
        superAdminOnly: true,
      },
      { label: "Akun", href: "/admin/akun", prefix: "/admin/akun" },
    ],
  },
];

export function navForRole(
  role: string | null | undefined,
  sections: NavSection[] = ADMIN_NAV,
): NavSection[] {
  const isSuperAdmin = role === "super_admin";

  return sections
    .map((section) => ({
      ...section,
      links: section.links.filter((link) => !link.superAdminOnly || isSuperAdmin),
    }))
    .filter((section) => section.links.length > 0);
}
