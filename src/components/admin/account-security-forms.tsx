"use client";

import { useActionState, useState } from "react";

import {
  changePassword,
  resetTwoFactor,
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

function ResetTwoFactorForm() {
  const [state, action, pending] = useActionState(resetTwoFactor, INITIAL);
  const [confirmed, setConfirmed] = useState(false);

  return (
    <form action={action} className="mt-4 space-y-3">
      <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
        Tindakan ini menghapus authenticator yang terpasang sekarang. Anda harus
        mendaftarkan ulang saat masuk berikutnya.
      </p>
      <Field
        id="reset-password"
        name="currentPassword"
        label="Kata sandi saat ini"
        autoComplete="current-password"
        placeholder="Masukkan kata sandi saat ini"
      />
      <label className="flex items-start gap-2 text-sm text-neutral-800">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
          className="mt-0.5"
        />
        Saya memahami authenticator saya akan dihapus.
      </label>
      <Feedback state={state} />
      <button
        type="submit"
        disabled={pending || !confirmed}
        className="rounded-md bg-red-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
      >
        {pending ? "Memproses…" : "Reset autentikasi dua faktor"}
      </button>
    </form>
  );
}

function RevokeSessionsForm() {
  const [state, action, pending] = useActionState(
    async (_previous: AccountActionState) => revokeAllSessions(),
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

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-neutral-900">
          Autentikasi dua faktor
        </h2>
        <ResetTwoFactorForm />
      </section>
    </div>
  );
}
