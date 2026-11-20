import "server-only";

import { headers } from "next/headers";

import { db } from "@/lib/db";
import { auditLog } from "@/lib/db/schema";
import { getSession } from "@/lib/session";

/**
 * Keys that must never reach the audit table. Credentials, TOTP secrets, backup
 * codes and session tokens all flow through the same mutation actions as
 * ordinary fields, so the snapshot is filtered by name rather than trusting
 * every caller to pre-sanitise. The pattern is intentionally broad: a false
 * positive only hides a harmless field, a false negative writes a secret to
 * disk forever.
 *
 * Matching keys are dropped entirely rather than replaced with a placeholder.
 * A redacted marker still records that a value existed and, for a short or
 * low-entropy secret, narrows a guess; the action name already says what
 * happened, so the field itself carries no audit value.
 */
const SENSITIVE_KEY_PATTERN = /password|secret|token|backupcode/i;

function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 8) {
    return "[truncated]";
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, depth + 1));
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "object" && value !== null) {
    const source = value as Record<string, unknown>;
    const output: Record<string, unknown> = {};

    for (const [key, nested] of Object.entries(source)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        continue;
      }
      output[key] = redactValue(nested, depth + 1);
    }

    return output;
  }

  return value;
}

export type AuditEntry = {
  action: string;
  entityType: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
};

/**
 * Appends one row to `auditLog`.
 *
 * The actor is read from the live session, never from the caller: an action
 * that accepted an actor id could be tricked into attributing a change to
 * somebody else.
 *
 * This function must never throw. Audit writes happen after the real mutation
 * has already committed, so a failure here would turn a successful edit into an
 * error page and tempt the operator to retry a change that already landed. A
 * failed audit row is logged to stderr instead.
 */
export async function recordAudit(entry: AuditEntry): Promise<void> {
  try {
    const session = await getSession();
    const requestHeaders = await headers();
    const forwardedFor = requestHeaders.get("x-forwarded-for");

    await db.insert(auditLog).values({
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      actorUserId: session?.user.id ?? null,
      actorEmail: session?.user.email ?? null,
      beforeJson: entry.before === undefined ? null : redactValue(entry.before),
      afterJson: entry.after === undefined ? null : redactValue(entry.after),
      ipAddress: forwardedFor?.split(",")[0]?.trim() || null,
      userAgent: requestHeaders.get("user-agent"),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`audit: failed to record "${entry.action}": ${message}`);
  }
}
