import { asc, eq } from "drizzle-orm";

import { CartProvider } from "@/components/cart-provider";
import { PublicFooter } from "@/components/public/public-footer";
import { PublicHeader } from "@/components/public/public-header";
import { db } from "@/lib/db";
import { socialLinks } from "@/lib/db/schema";
import { getSiteSettings } from "@/lib/settings";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [settings, socials] = await Promise.all([
    getSiteSettings(),
    db
      .select()
      .from(socialLinks)
      .where(eq(socialLinks.isActive, true))
      .orderBy(asc(socialLinks.sortOrder)),
  ]);

  return (
    <CartProvider>
      <div className="flex min-h-full flex-col bg-white text-neutral-900">
        <a
          href="#konten"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-neutral-900 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
        >
          Langsung ke konten
        </a>
        <PublicHeader settings={settings} />
        <main id="konten" className="flex-1">
          {children}
        </main>
        <PublicFooter settings={settings} socials={socials} />
      </div>
    </CartProvider>
  );
}
