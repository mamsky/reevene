import type { Metadata } from "next";
import { asc } from "drizzle-orm";

import {
  CreateStepForm,
  DeleteStepForm,
  EditStepForm,
  StepOrderButtons,
  type OrderStepRow,
} from "@/components/admin/order-step-forms";
import { MAX_ORDER_STEPS } from "@/app/actions/order-step-state";
import { db } from "@/lib/db";
import { orderSteps } from "@/lib/db/schema";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Langkah Pesan",
  robots: { index: false, follow: false },
};

export default async function LangkahPesanPage() {
  await requireAdmin();

  const rows = await db
    .select()
    .from(orderSteps)
    .orderBy(asc(orderSteps.sortOrder), asc(orderSteps.title));

  const items: OrderStepRow[] = rows.map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
  }));

  const activeCount = items.filter((item) => item.isActive).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Langkah Pesan</h1>
        <p className="mt-1 text-sm text-neutral-600">
          {items.length} dari maksimal {MAX_ORDER_STEPS} langkah · {activeCount} tampil di halaman
          publik. Gunakan tombol panah untuk mengubah urutan.
        </p>
      </div>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-base font-semibold text-neutral-900">Tambah langkah</h2>
        <div className="mt-4">
          <CreateStepForm />
        </div>
      </section>

      {items.length === 0 ? (
        <p
          data-testid="step-empty"
          className="rounded-lg border border-dashed border-neutral-300 bg-white p-6 text-sm text-neutral-600"
        >
          Belum ada langkah. Tambahkan langkah pertama di atas.
        </p>
      ) : (
        <ol data-testid="step-list" className="space-y-3">
          {items.map((step, index) => (
            <li
              key={step.id}
              data-testid={`step-row-${step.id}`}
              className="rounded-lg border border-neutral-200 bg-white p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-xs font-semibold text-white">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-neutral-900">{step.title}</p>
                    <p className="mt-1 max-w-prose text-sm text-neutral-600">{step.description}</p>
                    {step.isActive ? null : (
                      <span className="mt-2 inline-block rounded bg-neutral-200 px-2 py-0.5 text-xs font-medium text-neutral-700">
                        Tidak tampil
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <StepOrderButtons items={items} index={index} />
                  <DeleteStepForm id={step.id} title={step.title} />
                </div>
              </div>
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-medium text-neutral-700">
                  Ubah langkah
                </summary>
                <div className="mt-3 border-t border-neutral-200 pt-4">
                  <EditStepForm step={step} />
                </div>
              </details>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
