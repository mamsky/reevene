import type { Metadata } from "next";
import type { ReactNode } from "react";

import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Guarded shell for every real admin page.
 *
 * Calls `requireAdmin()` with no options, so an admin who has not enrolled in
 * TOTP is redirected to /admin/2fa/setup. That page lives in the `(admin-auth)`
 * group, outside this layout, which is what stops the redirect from looping.
 *
 * This is a rendering guard only. Server Actions must call `requireAdmin()`
 * themselves, because an action is a separate request that never passes
 * through this layout.
 */
export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireAdmin();

  return <div className="min-h-screen bg-neutral-50">{children}</div>;
}
