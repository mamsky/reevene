import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { env } from "@/env";
import { getSiteSettings } from "@/lib/settings";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/**
 * Built per request rather than as a constant because the brand name and
 * description are admin-editable; a static export would freeze them at build
 * time and every page would inherit stale branding.
 */
export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const brand = settings.brandName || "Reevene";
  const description =
    settings.seoDescription || `Katalog produk ${brand}. Pemesanan melalui WhatsApp.`;

  return {
    // Makes every relative URL in child metadata (canonical, openGraph images)
    // resolve to an absolute one, which crawlers require.
    metadataBase: new URL(env.APP_URL),
    title: {
      default: brand,
      template: `%s · ${brand}`,
    },
    description,
    applicationName: brand,
    openGraph: {
      type: "website",
      siteName: brand,
      title: brand,
      description,
      locale: "id_ID",
      url: "/",
    },
    twitter: {
      card: "summary_large_image",
      title: brand,
      description,
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
