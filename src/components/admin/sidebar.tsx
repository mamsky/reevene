"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type NavLink = { label: string; href: Route; exact?: boolean; prefix?: string };

type NavSection = { title: string; links: NavLink[] };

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
        href: "/admin/halaman/tentang" as Route,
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
      { label: "Akun", href: "/admin/akun", prefix: "/admin/akun" },
    ],
  },
];

function isActive(pathname: string, link: NavLink): boolean {
  if (link.exact) {
    return pathname === link.href;
  }
  if (link.prefix) {
    return pathname === link.prefix || pathname.startsWith(`${link.prefix}/`);
  }
  return pathname === link.href;
}

type SidebarContextValue = { open: boolean; toggle: () => void; close: () => void };

const SidebarContext = createContext<SidebarContextValue | null>(null);

export function SidebarProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  const close = useCallback(() => setOpen(false), []);
  const toggle = useCallback(() => setOpen((current) => !current), []);

  // React's documented alternative to a reset effect: adjust during render so
  // navigating does not cost an extra paint with the drawer still open.
  const [renderedPathname, setRenderedPathname] = useState(pathname);
  if (pathname !== renderedPathname) {
    setRenderedPathname(pathname);
    setOpen(false);
  }

  const value = useMemo<SidebarContextValue>(
    () => ({ open, toggle, close }),
    [open, toggle, close],
  );

  return (
    <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>
  );
}

function useSidebar(): SidebarContextValue {
  const context = useContext(SidebarContext);

  if (!context) {
    throw new Error("Sidebar components must be used inside a SidebarProvider");
  }

  return context;
}

export function MobileMenuButton() {
  const { open, toggle } = useSidebar();

  return (
    <button
      type="button"
      onClick={toggle}
      aria-expanded={open}
      aria-controls="admin-sidebar"
      aria-label="Buka menu navigasi"
      data-testid="sidebar-toggle"
      className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-neutral-300 bg-white text-neutral-700 transition hover:bg-neutral-100 lg:hidden"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        className="h-5 w-5"
      >
        <path d="M3 5h14M3 10h14M3 15h14" />
      </svg>
    </button>
  );
}

function NavList({ sections, pathname }: { sections: NavSection[]; pathname: string }) {
  return (
    <nav aria-label="Navigasi admin" className="flex-1 space-y-6 px-3 py-4">
      {sections.map((section) => (
        <div key={section.title}>
          <p className="px-2 pb-2 text-xs font-semibold tracking-wide text-neutral-500 uppercase">
            {section.title}
          </p>
          <ul className="space-y-1">
            {section.links.map((link) => {
              const active = isActive(pathname, link);

              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={`block rounded-md px-2 py-1.5 text-sm transition ${
                      active
                        ? "bg-neutral-900 font-medium text-white"
                        : "text-neutral-700 hover:bg-neutral-100"
                    }`}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function AdminSidebar({ sections = ADMIN_NAV }: { sections?: NavSection[] }) {
  const pathname = usePathname();
  const { open, close } = useSidebar();

  return (
    <>
      <aside
        id="admin-sidebar"
        data-testid="sidebar"
        className="hidden w-64 shrink-0 flex-col border-r border-neutral-200 bg-white lg:flex"
      >
        <div className="flex h-14 items-center border-b border-neutral-200 px-4">
          <span className="text-sm font-semibold text-neutral-900">Menu</span>
        </div>
        <NavList sections={sections} pathname={pathname} />
      </aside>

      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Tutup menu navigasi"
            onClick={close}
            className="absolute inset-0 h-full w-full bg-neutral-900/40"
          />
          <aside
            data-testid="sidebar-mobile"
            className="relative flex h-full w-64 flex-col bg-white shadow-xl"
          >
            <div className="flex h-14 items-center justify-between border-b border-neutral-200 px-4">
              <span className="text-sm font-semibold text-neutral-900">Menu</span>
              <button
                type="button"
                onClick={close}
                aria-label="Tutup menu navigasi"
                className="text-2xl leading-none text-neutral-500"
              >
                &times;
              </button>
            </div>
            <NavList sections={sections} pathname={pathname} />
          </aside>
        </div>
      ) : null}
    </>
  );
}
