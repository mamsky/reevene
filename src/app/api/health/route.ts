import { NextResponse } from "next/server";

import { pool } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Liveness plus readiness in one endpoint, because the container healthcheck
 * only has room for a single probe.
 *
 * The `SELECT 1` is what makes this useful: a process that is listening but has
 * lost MySQL would otherwise report healthy while every page 500s. It is
 * deliberately not cached, so a recovered database flips the container back to
 * healthy on the next interval.
 */
export async function GET() {
  try {
    await pool.query("SELECT 1");
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
