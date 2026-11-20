"use client";

import { useFormStatus } from "react-dom";

import { signOut } from "@/app/actions/auth";
import { MobileMenuButton } from "@/components/admin/sidebar";

function SignOutButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      data-testid="sign-out"
      className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-60"
    >
      {pending ? "Keluar…" : "Keluar"}
    </button>
  );
}

export function AdminHeader({
  brandName,
  email,
}: {
  brandName: string;
  email: string;
}) {
  return (
    <header className="flex h-14 items-center gap-3 border-b border-neutral-200 bg-white px-4 lg:px-8">
      <MobileMenuButton />
      <span
        data-testid="header-brand"
        className="truncate text-sm font-semibold text-neutral-900"
      >
        {brandName}
      </span>
      <div className="ml-auto flex items-center gap-3">
        <span
          data-testid="header-email"
          className="hidden max-w-[16rem] truncate text-sm text-neutral-600 sm:inline"
        >
          {email}
        </span>
        <form action={signOut}>
          <SignOutButton />
        </form>
      </div>
    </header>
  );
}
