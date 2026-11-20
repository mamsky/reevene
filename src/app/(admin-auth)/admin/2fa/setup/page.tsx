import { requireAdmin } from "@/lib/session";

export default async function TwoFactorSetupPage() {
  await requireAdmin({ allowUnenrolled: true });

  return (
    <main className="w-full max-w-md">
      <h1 className="text-2xl font-semibold text-neutral-900">
        Aktifkan autentikasi dua faktor
      </h1>
      <p className="mt-2 text-sm text-neutral-600">
        Pendaftaran TOTP akan tersedia di sini.
      </p>
    </main>
  );
}
