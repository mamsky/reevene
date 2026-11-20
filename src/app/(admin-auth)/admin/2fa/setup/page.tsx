import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/session";
import { TotpSetupForm } from "@/components/admin/totp-setup-form";

export const metadata: Metadata = {
  title: "Aktifkan 2FA",
  robots: { index: false, follow: false },
};

export default async function TwoFactorSetupPage() {
  const session = await requireAdmin({ allowUnenrolled: true });

  // Enrollment is a one-time flow: an admin who already verified a code must
  // not see the QR/secret again. Without this the setup page would re-issue a
  // fresh secret for an account that already has one.
  if (session.user.twoFactorEnabled) {
    redirect("/admin");
  }

  return (
    <main className="w-full max-w-md">
      <h1 className="text-2xl font-semibold text-neutral-900">
        Aktifkan autentikasi dua faktor
      </h1>
      <p className="mt-2 text-sm text-neutral-600">
        Wajib untuk semua admin Reevene.
      </p>
      <TotpSetupForm />
    </main>
  );
}
