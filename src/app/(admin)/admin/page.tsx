import { requireAdmin } from "@/lib/session";

export default async function AdminDashboardPage() {
  const session = await requireAdmin();

  return (
    <main className="p-8">
      <h1 className="text-2xl font-semibold text-neutral-900">Dasbor</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Masuk sebagai {session.user.email}
      </p>
    </main>
  );
}
