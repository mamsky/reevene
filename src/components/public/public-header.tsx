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
      {settings.logoKey ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={mediaUrl(settings.logoKey)}
          alt=""
          className="h-8 w-8 rounded object-cover"
          width={32}
          height={32}
        />
      ) : null}
      <span className="text-base">{settings.brandName}</span>
    </Link>
  );
}

export function PublicHeader({ settings }: { settings: SiteSettings }) {
  return (
    <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
        <Brand settings={settings} />

        <nav aria-label="Navigasi utama" className="hidden md:block">
          <ul className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="rounded px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900"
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
            className="hidden rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 sm:inline-block"
          >
            Pesan via WA
          </a>

          {/* A details/summary disclosure keeps the mobile drawer working with no client JavaScript. */}
          <details className="group md:hidden">
            <summary
              aria-label="Buka menu navigasi"
              data-testid="nav-toggle"
              className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded border border-neutral-300 text-neutral-700 [&::-webkit-details-marker]:hidden"
            >
              <span aria-hidden="true" className="text-lg leading-none">
                ☰
              </span>
            </summary>
            <nav
              aria-label="Navigasi seluler"
              className="absolute left-0 right-0 top-16 border-b border-neutral-200 bg-white p-4 shadow-sm"
            >
              <ul className="flex flex-col gap-1">
                {NAV_ITEMS.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="block rounded px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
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
                className="mt-3 block rounded-full bg-emerald-600 px-4 py-2 text-center text-sm font-semibold text-white"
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
