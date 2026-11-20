import type { Metadata } from "next";

import { AccountSecurityForms } from "@/components/admin/account-security-forms";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Akun",
  robots: { index: false, follow: false },
};

export default async function AccountPage() {
  const session = await requireAdmin();

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold text-neutral-900">Akun</h1>
      <p className="mt-1 text-sm text-neutral-600">
        Kelola kata sandi, sesi, dan autentikasi dua faktor.
      </p>
      <div className="mt-6">
        <AccountSecurityForms email={session.user.email} />
      </div>
    </div>
  );
}
