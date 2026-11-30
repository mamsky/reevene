import type { Metadata } from "next";
import { asc } from "drizzle-orm";

import { CreateUserForm, UserRow } from "@/components/admin/user-forms";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { requireSuperAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Pengguna" };

export default async function UsersPage() {
  await requireSuperAdmin();

  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      banned: user.banned,
    })
    .from(user)
    .orderBy(asc(user.createdAt));

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-semibold text-neutral-900">Pengguna</h1>
      <p className="mt-1 text-sm text-neutral-600">
        Kelola akun admin. Hanya super admin yang bisa mengubah data atau mereset kata sandi.
      </p>

      <section className="mt-6 rounded-lg border border-neutral-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-neutral-900">Tambah akun</h2>
        <div className="mt-3">
          <CreateUserForm />
        </div>
      </section>

      <section className="mt-6 overflow-hidden rounded-lg border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm" data-testid="user-table">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-xs tracking-wide text-neutral-500 uppercase">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">Nama &amp; email</th>
              <th scope="col" className="px-4 py-2 font-medium">Peran</th>
              <th scope="col" className="px-4 py-2 font-medium">Status</th>
              <th scope="col" className="px-4 py-2 font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {rows.map((row) => (
              <UserRow key={row.id} user={row} />
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
