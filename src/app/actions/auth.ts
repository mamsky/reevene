"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";

export async function signOut(): Promise<void> {
  try {
    await auth.api.signOut({ headers: await headers() });
  } catch {
    // A stale or already-revoked session must still land the user on the login
    // page, otherwise the Keluar button appears dead.
  }

  redirect("/admin/login");
}
