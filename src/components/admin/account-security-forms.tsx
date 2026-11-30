"use client";

import { useActionState } from "react";

import {
  changePassword,
  revokeAllSessions,
  type AccountActionState,
} from "@/app/actions/account";

const INITIAL: AccountActionState = {};

function Field({
  id,
  name,
  label,
  autoComplete,
  placeholder,
}: {
  id: string;
  name: string;
  label: string;
  autoComplete: string;
  placeholder: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-neutral-800">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type="password"
        autoComplete={autoComplete}
        placeholder={placeholder}
        required
        className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
      />
    </div>
  );
}

function Feedback({ state }: { state: AccountActionState }) {
  if (state.error) {
    return (
      <p role="alert" className="text-sm text-red-700">
        {state.error}
      </p>
    );
  }
  if (state.success) {
    return (
      <p role="status" className="text-sm text-green-700">
        {state.success}
      </p>
    );
  }
  return null;
}

function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePassword, INITIAL);

  return (
    <form action={action} className="mt-4 space-y-3">
      <Field
        id="password-current"
        name="currentPassword"
        label="Kata sandi saat ini"
        autoComplete="current-password"
        placeholder="Masukkan kata sandi saat ini"
      />
      <Field
        id="password-new"
        name="newPassword"
        label="Kata sandi baru (minimal 12 karakter)"
        autoComplete="new-password"
        placeholder="Minimal 12 karakter"
      />
      <Field
        id="password-confirm"
        name="confirmPassword"
        label="Ulangi kata sandi baru"
        autoComplete="new-password"
        placeholder="Ulangi kata sandi baru"
      />
      <Feedback state={state} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
      >
        {pending ? "Menyimpan…" : "Ubah kata sandi"}
      </button>
    </form>
  );
}

function RevokeSessionsForm() {
  const [state, action, pending] = useActionState(
    async () => revokeAllSessions(),
    INITIAL,
  );

  return (
    <form action={action} className="mt-4 space-y-3">
      <p className="text-sm text-neutral-700">
        Mengeluarkan semua sesi di semua perangkat, termasuk sesi ini. Anda akan
        diminta masuk kembali.
      </p>
      <Feedback state={state} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-900 disabled:opacity-60"
      >
        {pending ? "Memproses…" : "Keluarkan semua sesi"}
      </button>
    </form>
  );
}

export function AccountSecurityForms({ email }: { email: string }) {
  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-neutral-900">Kata sandi</h2>
        <p className="mt-1 text-sm text-neutral-600">
          Masuk sebagai {email}. Minimal 12 karakter.
        </p>
        <ChangePasswordForm />
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-neutral-900">Sesi</h2>
        <RevokeSessionsForm />
      </section>
    </div>
  );
}
