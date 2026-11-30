import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Shell for the unauthenticated entry points: /admin/login and
 * /admin/forbidden.
 *
 * This layout deliberately performs NO session check. Guarding it would
 * deadlock the only case it exists for: /admin/login must render for a visitor
 * with no session at all, and `requireAdmin()` would redirect that visitor
 * straight back into this same layout.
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
