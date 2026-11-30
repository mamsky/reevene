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
    <footer className="mt-16 border-t border-brand-gold/40 bg-brand-cream">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-base font-semibold">{settings.brandName}</p>
          {settings.tagline ? (
            <p className="mt-2 text-sm leading-relaxed text-brand-ink-soft">{settings.tagline}</p>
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
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-brand-gold/40 bg-brand-cream text-brand-ink-soft transition hover:border-brand-ink hover:text-brand-ink"
                  >
                    <SocialIcon platform={social.platform} />
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <nav aria-label="Navigasi footer">
          <p className="text-sm font-semibold text-brand-ink">Halaman</p>
          <ul className="mt-3 flex flex-col gap-2">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="text-sm text-brand-ink-soft hover:text-brand-ink hover:underline"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="text-sm font-semibold text-brand-ink">Kontak</p>
          <ul className="mt-3 flex flex-col gap-2 text-sm text-brand-ink-soft">
            {settings.addressLine ? (
              <li data-testid="footer-address">{settings.addressLine}</li>
            ) : null}
            {settings.email ? (
              <li>
                <a
                  href={`mailto:${settings.email}`}
                  data-testid="footer-email"
                  className="hover:text-brand-ink hover:underline"
                >
                  {settings.email}
                </a>
              </li>
            ) : null}
            {settings.phoneDisplay ? (
              <li data-testid="footer-phone">{settings.phoneDisplay}</li>
            ) : null}
            {settings.openingHours ? (
              <li data-testid="footer-hours">{settings.openingHours}</li>
            ) : null}
            {!settings.addressLine && !settings.email && !settings.phoneDisplay && !settings.openingHours ? (
              <li className="text-brand-ink-soft/80">Belum ada kontak yang ditambahkan.</li>
            ) : null}
          </ul>
        </div>

        <div>
          <p className="text-sm font-semibold text-brand-ink">Pemesanan</p>
          <p className="mt-3 text-sm leading-relaxed text-brand-ink-soft">
            Semua pesanan diproses lewat WhatsApp.
          </p>
          <a
            href={`https://wa.me/${settings.waNumber.trim()}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-block rounded-full bg-brand-orange px-4 py-2 text-sm font-semibold text-white hover:bg-brand-orange-dark"
          >
            Chat WhatsApp
          </a>
        </div>
      </div>

      <div className="border-t border-brand-gold/40">
        <p className="mx-auto max-w-6xl px-4 py-6 text-xs text-brand-ink-soft/80">
          © {year} {settings.brandName}
        </p>
      </div>
    </footer>
  );
}
