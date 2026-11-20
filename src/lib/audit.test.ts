import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  insertValues: vi.fn(),
  getSession: vi.fn(),
  headerValues: new Map<string, string>(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    insert: () => ({
      values: mocks.insertValues,
    }),
  },
}));

vi.mock("@/lib/session", () => ({
  getSession: mocks.getSession,
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(Object.fromEntries(mocks.headerValues)),
}));

const { recordAudit } = await import("@/lib/audit");

function lastInserted(): Record<string, unknown> {
  const calls = mocks.insertValues.mock.calls;
  const call = calls[calls.length - 1];
  if (!call) {
    throw new Error("recordAudit did not insert anything");
  }
  return call[0] as Record<string, unknown>;
}

function reset() {
  mocks.insertValues.mockReset();
  mocks.insertValues.mockResolvedValue(undefined);
  mocks.getSession.mockReset();
  mocks.getSession.mockResolvedValue({
    user: { id: "user-1", email: "admin@reevene.local" },
  });
  mocks.headerValues.clear();
}

describe("recordAudit", () => {
  it("strips password keys from the stored snapshot", async () => {
    reset();

    await recordAudit({
      action: "user.password",
      entityType: "user",
      entityId: "user-1",
      before: { password: "x", name: "y" },
      after: { password: "z", name: "w" },
    });

    const row = lastInserted();
    expect(row.beforeJson).not.toHaveProperty("password");
    expect(row.afterJson).not.toHaveProperty("password");
    expect(row.beforeJson).toMatchObject({ name: "y" });
    expect(row.afterJson).toMatchObject({ name: "w" });
  });

  it("drops secrets, tokens and backup codes at any depth", async () => {
    reset();

    await recordAudit({
      action: "auth.twofactor",
      entityType: "twoFactor",
      before: {
        secret: "JBSWY3DPEHPK3PXP",
        nested: { backupCodes: ["aaaa-bbbb"], keep: "visible" },
        list: [{ sessionToken: "abc" }],
      },
    });

    const row = lastInserted();
    const snapshot = row.beforeJson as Record<string, unknown>;
    expect(snapshot).not.toHaveProperty("secret");
    expect(snapshot.nested).toEqual({ keep: "visible" });
    expect((snapshot.list as Record<string, unknown>[])[0]).toEqual({});
  });

  it("derives the actor from the session instead of the entry", async () => {
    reset();

    await recordAudit({ action: "product.update", entityType: "products" });

    const row = lastInserted();
    expect(row.actorUserId).toBe("user-1");
    expect(row.actorEmail).toBe("admin@reevene.local");
  });

  it("records a null actor when nobody is signed in", async () => {
    reset();
    mocks.getSession.mockResolvedValue(null);

    await recordAudit({ action: "product.update", entityType: "products" });

    const row = lastInserted();
    expect(row.actorUserId).toBeNull();
    expect(row.actorEmail).toBeNull();
  });

  it("stores the first x-forwarded-for hop as the ip address", async () => {
    reset();
    mocks.headerValues.set("x-forwarded-for", "203.0.113.7, 10.0.0.1");
    mocks.headerValues.set("user-agent", "vitest");

    await recordAudit({ action: "product.update", entityType: "products" });

    const row = lastInserted();
    expect(row.ipAddress).toBe("203.0.113.7");
    expect(row.userAgent).toBe("vitest");
  });

  it("never throws when the insert fails", async () => {
    reset();
    mocks.insertValues.mockRejectedValue(new Error("Table 'auditLog' doesn't exist"));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      recordAudit({ action: "product.update", entityType: "products" }),
    ).resolves.toBeUndefined();

    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining("audit: failed to record \"product.update\""),
    );
    consoleError.mockRestore();
  });
});
