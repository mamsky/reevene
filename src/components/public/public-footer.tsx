import Link from "next/link";

import type { SiteSettings, SocialLink } from "@/lib/db/schema";

import { NAV_ITEMS } from "./public-header";
import { SocialIcon } from "./social-icon";

export function PublicFooter({
  settings,
  socials,
}: {
  settings: SiteSettings;
  socials: SocialLink[];
}) {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-16 border-t border-neutral-200 bg-neutral-50">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-base font-semibold">{settings.brandName}</p>
          {settings.tagline ? (
            <p className="mt-2 text-sm leading-relaxed text-neutral-600">{settings.tagline}</p>
          ) : null}
          {socials.length > 0 ? (
            <ul data-testid="footer-socials" className="mt-4 flex flex-wrap gap-3">
              {socials.map((social) => (
                <li key={social.id}>
                  <a
                    href={social.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={social.label}
                    title={social.label}
                    data-testid="footer-social"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-700 transition hover:border-neutral-900 hover:text-neutral-900"
                  >
                    <SocialIcon platform={social.platform} />
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <nav aria-label="Navigasi footer">
          <p className="text-sm font-semibold text-neutral-900">Halaman</p>
          <ul className="mt-3 flex flex-col gap-2">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="text-sm text-neutral-600 hover:text-neutral-900 hover:underline"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="text-sm font-semibold text-neutral-900">Kontak</p>
          <ul className="mt-3 flex flex-col gap-2 text-sm text-neutral-600">
            {settings.addressLine ? (
              <li data-testid="footer-address">{settings.addressLine}</li>
            ) : null}
            {settings.email ? (
              <li>
                <a
                  href={`mailto:${settings.email}`}
                  data-testid="footer-email"
                  className="hover:text-neutral-900 hover:underline"
                >
                  {settings.email}
                </a>
              </li>
            ) : null}
            {settings.phoneDisplay ? (
              <li data-testid="footer-phone">{settings.phoneDisplay}</li>
            ) : null}
            {!settings.addressLine && !settings.email && !settings.phoneDisplay ? (
              <li className="text-neutral-500">Belum ada kontak yang ditambahkan.</li>
            ) : null}
          </ul>
        </div>

        <div>
          <p className="text-sm font-semibold text-neutral-900">Pemesanan</p>
          <p className="mt-3 text-sm leading-relaxed text-neutral-600">
            Semua pesanan diproses lewat WhatsApp.
          </p>
          <a
            href={`https://wa.me/${settings.waNumber.trim()}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-block rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Chat WhatsApp
          </a>
        </div>
      </div>

      <div className="border-t border-neutral-200">
        <p className="mx-auto max-w-6xl px-4 py-6 text-xs text-neutral-500">
          © {year} {settings.brandName}
        </p>
      </div>
    </footer>
  );
}
