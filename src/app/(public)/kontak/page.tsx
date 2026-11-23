import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";

import { ContactForm } from "@/components/contact-form";
import { db } from "@/lib/db";
import { socialLinks, type SocialLink } from "@/lib/db/schema";
import { isSafeMapsEmbedUrl, telHref } from "@/lib/contact";
import { getSiteSettings } from "@/lib/settings";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const brand = settings.brandName || "Reevene";

  return {
    // `absolute` bypasses the root layout's `%s · Reevene` template.
    title: { absolute: `Kontak · ${brand}` },
    description: `Alamat, peta, dan kontak WhatsApp atau email ${brand}.`,
    alternates: { canonical: "/kontak" },
  };
}

/** Inline paths keep the page dependency-free; an unknown platform falls back to a letter. */
const ICONS: Record<string, string> = {
  instagram:
    "M12 2.2c3.2 0 3.6 0 4.9.07 1.2.06 1.8.25 2.2.42.6.23 1 .5 1.4 1 .5.4.8.8 1 1.4.2.4.4 1 .4 2.2.1 1.3.1 1.7.1 4.9s0 3.6-.1 4.9c0 1.2-.2 1.8-.4 2.2-.2.6-.5 1-1 1.4-.4.5-.8.8-1.4 1-.4.2-1 .4-2.2.4-1.3.1-1.7.1-4.9.1s-3.6 0-4.9-.1c-1.2 0-1.8-.2-2.2-.4-.6-.2-1-.5-1.4-1-.5-.4-.8-.8-1-1.4-.2-.4-.4-1-.4-2.2C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.9c0-1.2.2-1.8.4-2.2.2-.6.5-1 1-1.4.4-.5.8-.8 1.4-1 .4-.2 1-.4 2.2-.4C8.4 2.2 8.8 2.2 12 2.2Zm0 5.1a4.7 4.7 0 1 0 0 9.4 4.7 4.7 0 0 0 0-9.4Zm0 7.7a3 3 0 1 1 0-6 3 3 0 0 1 0 6Zm6-7.9a1.1 1.1 0 1 1-2.2 0 1.1 1.1 0 0 1 2.2 0Z",
  tiktok:
    "M16.6 2h-3v13.2a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9.6a5.8 5.8 0 1 0 4.8 5.7V8.9c1 .8 2.2 1.2 3.5 1.2V7a3.6 3.6 0 0 1-3.5-3.5V2Z",
  whatsapp:
    "M12 2a9.9 9.9 0 0 0-8.5 15L2 22l5.2-1.4A9.9 9.9 0 1 0 12 2Zm0 18a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 20Zm4.5-5.9c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.6.1-.2.2-.6.8-.8 1-.1.2-.3.2-.5.1a6.5 6.5 0 0 1-1.9-1.2 7.2 7.2 0 0 1-1.3-1.7c-.1-.2 0-.4.1-.5l.4-.5c.1-.2.2-.3.3-.5 0-.2 0-.3-.1-.4l-.7-1.7c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.4-.3.3-.9.9-.9 2.1s.9 2.4 1 2.6c.1.2 1.7 2.7 4.2 3.7 1.5.6 2.1.6 2.9.5.5-.1 1.4-.6 1.6-1.2.2-.6.2-1.1.1-1.2-.1-.1-.2-.2-.4-.3Z",
  facebook:
    "M13.5 22v-8h2.7l.4-3.2h-3.1V8.7c0-.9.3-1.6 1.7-1.6h1.5V4.2c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.4H7.3V14h2.6v8h3.6Z",
  youtube:
    "M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8A26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8ZM10 15.2V8.8l5.2 3.2-5.2 3.2Z",
  x: "M17.5 3h3.1l-6.8 7.8L21 21h-5.6l-4.4-5.8L5.9 21H2.8l7.3-8.3L2 3h5.7l4.1 5.4L17.5 3Zm-1.1 16.1h1.7L7.6 4.8H5.8l10.6 14.3Z",
  twitter:
    "M17.5 3h3.1l-6.8 7.8L21 21h-5.6l-4.4-5.8L5.9 21H2.8l7.3-8.3L2 3h5.7l4.1 5.4L17.5 3Zm-1.1 16.1h1.7L7.6 4.8H5.8l10.6 14.3Z",
  linkedin:
    "M6.9 8.7H3.6V21h3.3V8.7ZM5.3 3a1.9 1.9 0 1 0 0 3.9 1.9 1.9 0 0 0 0-3.9ZM20.4 21h-3.3v-6.4c0-1.6-.6-2.6-2-2.6-1.1 0-1.7.7-2 1.4-.1.3-.1.6-.1 1V21H9.7s0-10.4 0-12.3H13v1.7c.4-.7 1.2-1.7 3-1.7 2.2 0 3.9 1.4 3.9 4.5V21Z",
};

function SocialIcon({ platform }: { platform: string }) {
  const path = ICONS[platform.toLowerCase()];

  if (!path) {
    return (
      <span aria-hidden="true" className="text-sm font-semibold uppercase">
        {platform.slice(0, 1)}
      </span>
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
      <path d={path} />
    </svg>
  );
}

function SectionHeading({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="text-lg font-semibold tracking-tight text-neutral-900">
      {children}
    </h2>
  );
}

export default async function ContactPage() {
  const [settings, socials] = await Promise.all([
    getSiteSettings(),
    db
      .select()
      .from(socialLinks)
      .where(eq(socialLinks.isActive, true))
      .orderBy(asc(socialLinks.sortOrder), asc(socialLinks.id)),
  ]);

  const brand = settings.brandName || "Reevene";
  const phone = telHref(settings.phoneDisplay);
  const mapUrl = isSafeMapsEmbedUrl(settings.mapsEmbedUrl) ? settings.mapsEmbedUrl : null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 data-testid="contact-heading" className="text-2xl font-semibold tracking-tight text-neutral-900">
        Hubungi {brand}
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-neutral-600">
        Punya pertanyaan soal produk atau pesanan? Hubungi kami lewat WhatsApp, email, atau telepon.
      </p>

      <div className="mt-10 grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="kontak-info">
          <SectionHeading id="kontak-info">Informasi kontak</SectionHeading>
          <ul data-testid="contact-info" className="mt-4 flex flex-col gap-3 text-sm text-neutral-700">
            {settings.addressLine ? (
              <li data-testid="contact-address" className="leading-relaxed">
                {settings.addressLine}
              </li>
            ) : null}
            {settings.email ? (
              <li>
                <a
                  data-testid="contact-email"
                  href={`mailto:${settings.email}`}
                  className="underline underline-offset-2 hover:text-neutral-900"
                >
                  {settings.email}
                </a>
              </li>
            ) : null}
            {settings.phoneDisplay && phone ? (
              <li>
                <a
                  data-testid="contact-phone"
                  href={phone}
                  className="underline underline-offset-2 hover:text-neutral-900"
                >
                  {settings.phoneDisplay}
                </a>
              </li>
            ) : null}
            {!settings.addressLine && !settings.email && !settings.phoneDisplay ? (
              <li data-testid="contact-info-empty" className="text-neutral-500">
                Belum ada kontak yang ditambahkan.
              </li>
            ) : null}
          </ul>

          {socials.length > 0 ? (
            <div className="mt-8">
              <SectionHeading id="kontak-sosial">Media sosial</SectionHeading>
              <ul data-testid="contact-socials" className="mt-3 flex flex-wrap gap-2">
                {socials.map((social: SocialLink) => (
                  <li key={social.id}>
                    <a
                      href={social.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={social.label}
                      title={social.label}
                      data-testid="contact-social"
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-neutral-300 text-neutral-700 hover:border-neutral-400 hover:bg-neutral-50 hover:text-neutral-900"
                    >
                      <SocialIcon platform={social.platform} />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        <section aria-labelledby="kontak-form">
          <SectionHeading id="kontak-form">Kirim pesan</SectionHeading>
          <ContactForm
            waNumber={settings.waNumber}
            brandName={brand}
            email={settings.email}
          />
        </section>
      </div>

      {mapUrl ? (
        <section aria-labelledby="kontak-peta" className="mt-12">
          <SectionHeading id="kontak-peta">Lokasi</SectionHeading>
          <div className="mt-4 overflow-hidden rounded-xl border border-neutral-200">
            <iframe
              data-testid="contact-map"
              src={mapUrl}
              title={`Peta lokasi ${brand}`}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
              className="h-80 w-full border-0"
            />
          </div>
        </section>
      ) : null}
    </div>
  );
}
