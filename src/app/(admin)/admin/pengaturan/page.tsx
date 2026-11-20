import type { Metadata } from "next";

import { LogoUploadForm, SettingsForm } from "@/components/admin/settings-form";
import { requireAdmin } from "@/lib/session";
import { getSiteSettings } from "@/lib/settings";

export const metadata: Metadata = {
  title: "Pengaturan",
  robots: { index: false, follow: false },
};

export default async function PengaturanPage() {
  await requireAdmin();
  const settings = await getSiteSettings();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-neutral-900">Pengaturan</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Identitas toko, nomor WhatsApp, dan metadata SEO. Perubahan langsung tampil di situs
          publik.
        </p>
      </div>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-base font-semibold text-neutral-900">Logo</h2>
        <p className="mt-1 text-xs text-neutral-500">
          Format JPEG, PNG, atau WebP. Maksimal 2 MB. Gambar akan dikonversi otomatis.
        </p>
        <LogoUploadForm currentKey={settings.logoKey} />
      </section>

      <SettingsForm settings={settings} />
    </div>
  );
}
