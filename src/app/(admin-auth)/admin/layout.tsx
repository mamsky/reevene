import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Shell for the unauthenticated entry points: /admin/login, /admin/2fa and
 * /admin/2fa/setup.
 *
 * This layout deliberately performs NO session check. Guarding it would
 * deadlock two legitimate cases: /admin/login must render for a visitor with no
 * session at all, and /admin/2fa must render for a visitor whose only
 * credential is the short-lived `two_factor` cookie, because the two-factor
 * plugin clears the session while a challenge is outstanding. `requireAdmin()`
 * would redirect both back into this same layout.
 *
 * /admin/2fa/setup is the one page in this group that does need a session, so
 * it calls `requireAdmin({ allowUnenrolled: true })` itself.
 */
export default function AdminAuthLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-50 p-4">
      {children}
    </div>
  );
}
