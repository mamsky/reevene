"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";

import { Modal } from "@/components/admin/modal";

import { createUserAccount, resetUserPassword, updateUserAccount } from "@/app/actions/users";
import {
  IDLE_CREATE_USER_STATE,
  IDLE_USER_ROW_STATE,
  type CreateUserActionState,
  type UserRowActionState,
} from "@/app/actions/user-state";

const ROLE_LABEL: Record<string, string> = {
  user: "Pengguna",
  admin: "Admin",
  super_admin: "Super admin",
};

function Feedback({ state }: { state: CreateUserActionState | UserRowActionState }) {
  if (state.status === "idle") return null;

  return (
    <p
      role={state.status === "error" ? "alert" : "status"}
      data-testid={state.status === "error" ? "user-error" : "user-success"}
      className={`mt-2 text-sm ${state.status === "error" ? "text-red-700" : "text-emerald-700"}`}
    >
      {state.message}
    </p>
  );
}

export function CreateUserForm() {
  const [state, action, pending] = useActionState(createUserAccount, IDLE_CREATE_USER_STATE);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.status === "success") formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-3" data-testid="create-user-form">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="user-name" className="block text-sm font-medium text-neutral-700">
            Nama
          </label>
          <input
            id="user-name"
            name="name"
            required
            maxLength={120}
            autoComplete="off"
            placeholder="Contoh: Siti Rahma"
            className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="user-email" className="block text-sm font-medium text-neutral-700">
            Email
          </label>
          <input
            id="user-email"
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="off"
            placeholder="nama@contoh.com"
            className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="user-password" className="block text-sm font-medium text-neutral-700">
            Kata sandi
          </label>
          <input
            id="user-password"
            name="password"
            type="password"
            required
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
            className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
          />
          <p className="mt-1 text-xs text-neutral-500">
            Minimal 12 karakter. Akun baru selalu dibuat dengan peran admin.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          data-testid="user-submit"
          className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-60"
        >
          {pending ? "Menyimpan…" : "Buat akun"}
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

type UserRowProps = {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    banned: boolean;
  };
};

export function UserRow({ user }: UserRowProps) {
  const [open, setOpen] = useState(false);

  return (
    <tr data-testid={`user-row-${user.email}`}>
      <td className="px-4 py-3">
        <p className="font-medium text-neutral-900">{user.name}</p>
        <p className="mt-0.5 text-xs text-neutral-500">{user.email}</p>
      </td>
      <td className="px-4 py-3 text-neutral-700">
        <span
          data-testid={`user-role-${user.email}`}
          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
            user.role === "super_admin"
              ? "bg-amber-100 text-amber-900"
              : "bg-neutral-100 text-neutral-700"
          }`}
        >
          {ROLE_LABEL[user.role] ?? user.role}
        </span>
      </td>
      <td className="px-4 py-3 text-xs text-neutral-600">
        {user.banned ? <span className="text-red-700">Diblokir</span> : <span>Aktif</span>}
      </td>
      <td className="px-4 py-3">
        <button
          type="button"
          onClick={() => setOpen(true)}
          data-testid={`user-edit-${user.id}`}
          className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-50"
        >
          Ubah
        </button>
        <Modal open={open} title="Ubah akun" onClose={() => setOpen(false)} testId="user-modal" size="md">
          <UserEditForm user={user} />
        </Modal>
      </td>
    </tr>
  );
}

function UserEditForm({ user }: UserRowProps) {
  const router = useRouter();
  const [editState, editAction, editPending] = useActionState(
    updateUserAccount,
    IDLE_USER_ROW_STATE,
  );
  const [resetState, resetAction, resetPending] = useActionState(
    resetUserPassword,
    IDLE_USER_ROW_STATE,
  );

  useEffect(() => {
    if (editState.status === "success") router.refresh();
  }, [editState, router]);

  return (
    <div className="space-y-5">
      <form action={editAction} className="space-y-3" data-testid={`user-edit-form-${user.id}`}>
        <input type="hidden" name="userId" value={user.id} />
        <div>
          <label htmlFor={`user-name-${user.id}`} className="block text-sm font-medium text-neutral-700">
            Nama
          </label>
          <input
            id={`user-name-${user.id}`}
            name="name"
            defaultValue={user.name}
            required
            maxLength={120}
            className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor={`user-email-${user.id}`} className="block text-sm font-medium text-neutral-700">
            Email
          </label>
          <input
            id={`user-email-${user.id}`}
            name="email"
            type="email"
            defaultValue={user.email}
            required
            maxLength={254}
            className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
          />
        </div>
        <p className="text-xs text-neutral-500">Peran: {ROLE_LABEL[user.role] ?? user.role}.</p>
        <button
          type="submit"
          disabled={editPending}
          data-testid={`user-save-${user.id}`}
          className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-60"
        >
          {editPending ? "Menyimpan…" : "Simpan"}
        </button>
        <Feedback state={editState} />
      </form>

      <div className="border-t border-neutral-200 pt-4">
        <p className="text-sm font-medium text-neutral-900">Reset kata sandi</p>
        <p className="mt-1 text-xs text-neutral-500">
          Kata sandi direset ke default dan semua sesi akun ini langsung keluar.
        </p>
        <form action={resetAction} className="mt-2">
          <input type="hidden" name="userId" value={user.id} />
          <button
            type="submit"
            disabled={resetPending}
            data-testid={`user-reset-${user.id}`}
            className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-50 disabled:opacity-60"
          >
            {resetPending ? "Mereset…" : "Reset password"}
          </button>
        </form>
        <Feedback state={resetState} />
      </div>
    </div>
  );
}
