import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { TwoFactorChallengeForm } from "@/components/admin/two-factor-challenge-form";
import { auth } from "@/lib/auth";
import { getSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Verifikasi dua faktor",
  robots: { index: false, follow: false },
};

export default async function TwoFactorChallengePage() {
  // A visitor who already completed the challenge has a session and no business
  // on this page; sending them to the dashboard also prevents a stale tab from
  // re-running the form against an expired challenge cookie.
  const session = await getSession();
  if (session) {
    redirect("/admin");
  }

  // The two-factor plugin stores the pending challenge identifier in this
  // cookie. Without it there is nothing to verify, and letting the form submit
  // would only surface an "expired challenge" error after a round trip. The
  // name comes from the auth context because better-auth namespaces cookies as
  // `<prefix>.<name>`, so a hardcoded guess silently never matches.
  const context = await auth.$context;
  const challengeCookie = context.createAuthCookie("two_factor").name;
  const cookieStore = await cookies();
  if (!cookieStore.has(challengeCookie)) {
    redirect("/admin/login");
  }

  return (
    <main className="w-full max-w-sm">
      <h1 className="text-2xl font-semibold text-neutral-900">
        Verifikasi dua faktor
      </h1>
      <p className="mt-2 text-sm text-neutral-600">
        Masukkan kode dari aplikasi authenticator Anda untuk melanjutkan.
      </p>
      <TwoFactorChallengeForm />
    </main>
  );
}
