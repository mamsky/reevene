import Link from "next/link";

import { CartLink } from "@/components/cart-link";
import { mediaUrl } from "@/lib/media";
import type { SiteSettings } from "@/lib/db/schema";

export const NAV_ITEMS = [
  { href: "/", label: "Beranda" },
  { href: "/produk", label: "Produk" },
  { href: "/tentang", label: "Tentang" },
  { href: "/cara-pesan", label: "Cara Pesan" },
  { href: "/kontak", label: "Kontak" },
] as const;

export function siteWhatsAppHref(settings: SiteSettings): string {
  const number = settings.waNumber.trim();
  const text = `Halo ${settings.brandName}, saya ingin bertanya tentang produk.`;

  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

function Brand({ settings }: { settings: SiteSettings }) {
  return (
    <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={settings.logoKey ? mediaUrl(settings.logoKey) : "/logo.png"}
        alt=""
        className="h-10 w-auto max-w-[9rem] object-contain"
      />
      <span className="text-base text-brand-ink">{settings.brandName}</span>
    </Link>
  );
}

export function PublicHeader({ settings }: { settings: SiteSettings }) {
  return (
    <header className="sticky top-0 z-40 border-b border-brand-gold/40 bg-brand-cream/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
        <Brand settings={settings} />

        <nav aria-label="Navigasi utama" className="hidden md:block">
          <ul className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="rounded px-3 py-2 text-sm font-medium text-brand-ink-soft transition hover:bg-brand-sand hover:text-brand-ink"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <CartLink />

          <a
            href={siteWhatsAppHref(settings)}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="header-wa-link"
            className="hidden rounded-full bg-brand-orange px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-orange-dark sm:inline-block"
          >
            Pesan via WA
          </a>

          {/* A details/summary disclosure keeps the mobile drawer working with no client JavaScript. */}
          <details className="group md:hidden">
            <summary
              aria-label="Buka menu navigasi"
              data-testid="nav-toggle"
              className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded border border-brand-gold/60 text-brand-ink [&::-webkit-details-marker]:hidden"
            >
              <span aria-hidden="true" className="text-lg leading-none">
                ☰
              </span>
            </summary>
            <nav
              aria-label="Navigasi seluler"
              className="absolute left-0 right-0 top-16 border-b border-brand-gold/40 bg-brand-cream p-4 shadow-sm"
            >
              <ul className="flex flex-col gap-1">
                {NAV_ITEMS.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="block rounded px-3 py-2 text-sm font-medium text-brand-ink-soft hover:bg-brand-sand"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
              <a
                href={siteWhatsAppHref(settings)}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 block rounded-full bg-brand-orange px-4 py-2 text-center text-sm font-semibold text-white"
              >
                Pesan via WA
              </a>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
