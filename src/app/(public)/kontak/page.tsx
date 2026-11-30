import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";

import { ContactForm } from "@/components/contact-form";
import { db } from "@/lib/db";
import { socialLinks, type SocialLink } from "@/lib/db/schema";
import { isSafeMapsEmbedUrl, telHref } from "@/lib/contact";
import { getSiteSettings } from "@/lib/settings";
import { SocialIcon } from "@/components/public/social-icon";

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
function SectionHeading({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="text-lg font-semibold tracking-tight text-brand-ink">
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
      <h1 data-testid="contact-heading" className="text-2xl font-semibold tracking-tight text-brand-ink">
        Hubungi {brand}
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-brand-ink-soft">
        Punya pertanyaan soal produk atau pesanan? Hubungi kami lewat WhatsApp, email, atau telepon.
      </p>

      <div className="mt-10 grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="kontak-info">
          <SectionHeading id="kontak-info">Informasi kontak</SectionHeading>
          <ul data-testid="contact-info" className="mt-4 flex flex-col gap-3 text-sm text-brand-ink-soft">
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
                  className="underline underline-offset-2 hover:text-brand-ink"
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
                  className="underline underline-offset-2 hover:text-brand-ink"
                >
                  {settings.phoneDisplay}
                </a>
              </li>
            ) : null}
            {settings.openingHours ? (
              <li data-testid="contact-hours">{settings.openingHours}</li>
            ) : null}
            {!settings.addressLine && !settings.email && !settings.phoneDisplay && !settings.openingHours ? (
              <li data-testid="contact-info-empty" className="text-brand-ink-soft/80">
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
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-brand-gold/60 text-brand-ink-soft hover:border-brand-orange hover:bg-brand-cream hover:text-brand-ink"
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
          <div className="mt-4 overflow-hidden rounded-xl border border-brand-gold/40">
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
