"use server";

import { count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { orderSteps } from "@/lib/db/schema";
import { requireAdmin } from "@/lib/session";
import { orderStepSchema } from "@/lib/validation/orderStep";
import { idListSchema, readId } from "@/lib/validation/shared";

import {
  MAX_ORDER_STEPS,
  type OrderStepActionState,
  type OrderStepFieldKey,
} from "./order-step-state";

const FIELD_KEYS: OrderStepFieldKey[] = ["title", "description", "sortOrder", "isActive"];

function fieldErrorsFrom(
  issues: { path: PropertyKey[]; message: string }[],
): Partial<Record<OrderStepFieldKey, string>> {
  const errors: Partial<Record<OrderStepFieldKey, string>> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "");
    if (!FIELD_KEYS.includes(key as OrderStepFieldKey)) continue;
    const typed = key as OrderStepFieldKey;
    if (errors[typed]) continue;
    errors[typed] = issue.message;
  }
  return errors;
}

function revalidateStepSurfaces(): void {
  revalidatePath("/cara-pesan");
  revalidatePath("/admin/langkah-pesan");
}

function readStepForm(formData: FormData) {
  return orderStepSchema.safeParse({
    title: formData.get("title") ?? "",
    description: formData.get("description") ?? "",
    sortOrder: Number(formData.get("sortOrder") ?? 0),
    isActive: formData.get("isActive") ?? false,
  });
}

async function countSteps(): Promise<number> {
  const [row] = await db.select({ value: count() }).from(orderSteps);
  return Number(row?.value ?? 0);
}

export async function createStep(
  _previous: OrderStepActionState,
  formData: FormData,
): Promise<OrderStepActionState> {
  await requireAdmin();

  const parsed = readStepForm(formData);
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Data langkah tidak valid.",
      fieldErrors: fieldErrorsFrom(parsed.error.issues),
    };
  }

  const total = await countSteps();
  if (total >= MAX_ORDER_STEPS) {
    return {
      status: "error",
      message: `Maksimal ${MAX_ORDER_STEPS} langkah. Hapus salah satu sebelum menambah.`,
    };
  }

  const id = crypto.randomUUID();

  await db.insert(orderSteps).values({
    id,
    title: parsed.data.title,
    description: parsed.data.description,
    sortOrder: parsed.data.sortOrder,
    isActive: parsed.data.isActive,
  });

  await recordAudit({
    action: "orderStep.create",
    entityType: "orderStep",
    entityId: id,
    after: {
      title: parsed.data.title,
      description: parsed.data.description,
      sortOrder: parsed.data.sortOrder,
      isActive: parsed.data.isActive,
    },
  });

  revalidateStepSurfaces();

  return { status: "success", message: `Langkah "${parsed.data.title}" berhasil dibuat.` };
}

export async function updateStep(
  _previous: OrderStepActionState,
  formData: FormData,
): Promise<OrderStepActionState> {
  await requireAdmin();

  const id = readId(formData.get("id"));
  if (id === null) {
    return { status: "error", message: "Langkah tidak ditemukan." };
  }
  const parsed = readStepForm(formData);
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Data langkah tidak valid.",
      fieldErrors: fieldErrorsFrom(parsed.error.issues),
    };
  }

  const [before] = await db.select().from(orderSteps).where(eq(orderSteps.id, id)).limit(1);
  if (!before) {
    return { status: "error", message: "Langkah tidak ditemukan." };
  }

  await db
    .update(orderSteps)
    .set({
      title: parsed.data.title,
      description: parsed.data.description,
      sortOrder: parsed.data.sortOrder,
      isActive: parsed.data.isActive,
    })
    .where(eq(orderSteps.id, id));

  await recordAudit({
    action: "orderStep.update",
    entityType: "orderStep",
    entityId: id,
    before: {
      title: before.title,
      description: before.description,
      sortOrder: before.sortOrder,
      isActive: before.isActive,
    },
    after: {
      title: parsed.data.title,
      description: parsed.data.description,
      sortOrder: parsed.data.sortOrder,
      isActive: parsed.data.isActive,
    },
  });

  revalidateStepSurfaces();

  return { status: "success", message: `Langkah "${parsed.data.title}" berhasil disimpan.` };
}

export async function deleteStep(
  _previous: OrderStepActionState,
  formData: FormData,
): Promise<OrderStepActionState> {
  await requireAdmin();

  const id = readId(formData.get("id"));
  if (id === null) {
    return { status: "error", message: "Langkah tidak ditemukan." };
  }
  const [before] = await db.select().from(orderSteps).where(eq(orderSteps.id, id)).limit(1);
  if (!before) {
    return { status: "error", message: "Langkah tidak ditemukan." };
  }

  await db.delete(orderSteps).where(eq(orderSteps.id, id));

  await recordAudit({
    action: "orderStep.delete",
    entityType: "orderStep",
    entityId: id,
    before: {
      title: before.title,
      description: before.description,
      sortOrder: before.sortOrder,
      isActive: before.isActive,
    },
  });

  revalidateStepSurfaces();

  return { status: "success", message: `Langkah "${before.title}" berhasil dihapus.` };
}

/**
 * Rewrites `sortOrder` for every submitted id in one transaction, so a failure
 * cannot leave two steps sharing an order value.
 */
export async function reorderSteps(
  _previous: OrderStepActionState,
  formData: FormData,
): Promise<OrderStepActionState> {
  await requireAdmin();

  const parsed = idListSchema.safeParse(formData.get("order") ?? "");
  if (!parsed.success) {
    return { status: "error", message: "Tidak ada langkah untuk diurutkan." };
  }
  const ids = parsed.data;

  const rows = await db.select({ id: orderSteps.id }).from(orderSteps);
  const known = new Set(rows.map((row) => row.id));
  if (ids.length !== known.size || ids.some((id) => !known.has(id))) {
    return { status: "error", message: "Daftar langkah tidak cocok dengan data tersimpan." };
  }

  await db.transaction(async (tx) => {
    for (let index = 0; index < ids.length; index += 1) {
      await tx
        .update(orderSteps)
        .set({ sortOrder: index })
        .where(eq(orderSteps.id, ids[index]!));
    }
  });

  await recordAudit({
    action: "orderStep.reorder",
    entityType: "orderStep",
    after: { order: ids },
  });

  revalidateStepSurfaces();

  return { status: "success", message: "Urutan langkah disimpan." };
}
