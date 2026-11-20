import type { Metadata } from "next";
import type { ReactNode } from "react";

import { Breadcrumbs } from "@/components/admin/breadcrumbs";
import { AdminHeader } from "@/components/admin/header";
import { AdminSidebar, SidebarProvider } from "@/components/admin/sidebar";
import { ToastProvider } from "@/components/admin/toast";
import { PLACEHOLDER_WA_NUMBER, getSiteSettings } from "@/lib/settings";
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
  const session = await requireAdmin();
  const settings = await getSiteSettings();

  return (
    <ToastProvider>
      <SidebarProvider>
        <div className="flex min-h-screen bg-neutral-50">
          <AdminSidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <AdminHeader brandName={settings.brandName} email={session.user.email} />
            {settings.waNumber === PLACEHOLDER_WA_NUMBER ? (
              <p
                role="status"
                data-testid="placeholder-banner"
                className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900 lg:px-8"
              >
                Nomor WhatsApp masih placeholder — ganti di Pengaturan sebelum situs
                dipublikasikan.
              </p>
            ) : null}
            <Breadcrumbs />
            <main className="flex-1 p-4 lg:p-8">{children}</main>
          </div>
        </div>
      </SidebarProvider>
    </ToastProvider>
  );
}
