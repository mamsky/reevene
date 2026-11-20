import type { Metadata } from "next";

import { LoginForm } from "@/components/admin/login-form";

export const metadata: Metadata = {
  title: "Masuk",
};

/**
 * `?next=` arrives from `proxy.ts` and is therefore attacker-controllable, so it
 * is only honoured when it is a same-origin absolute path. `//evil.com` and
 * `/\evil.com` are protocol-relative and would leave the site.
 */
function safeNext(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !raw.startsWith("/")) return "/admin";
  if (raw.startsWith("//") || raw.startsWith("/\\")) return "/admin";
  return raw;
}

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;

  return (
    <main className="w-full max-w-sm">
      <div className="rounded-xl border border-neutral-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold text-neutral-900">Masuk</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Panel admin Reevene. Hanya untuk pengelola toko.
        </p>
        <LoginForm next={safeNext(params.next)} />
      </div>
      <p className="mt-6 text-center text-xs text-neutral-500">
        Lupa password? Hubungi developer.
      </p>
    </main>
  );
}
