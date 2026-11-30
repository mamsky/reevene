import { beforeEach, describe, expect, it, vi } from "vitest";

const getSessionMock = vi.fn();
const redirectMock = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT:${path}`);
});

vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: getSessionMock } },
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

const { requireAdmin, requireSuperAdmin } = await import("@/lib/session");

function adminSession(overrides: Record<string, unknown> = {}) {
  return {
    session: { id: "s1", token: "t1", userId: "u1" },
    user: {
      id: "u1",
      email: "admin@reevene.local",
      role: "admin",
      ...overrides,
    },
  };
}

beforeEach(() => {
  getSessionMock.mockReset();
  redirectMock.mockClear();
});

describe("requireAdmin", () => {
  it("redirects to login when there is no session", async () => {
    getSessionMock.mockResolvedValue(null);

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT:/admin/login");
  });

  it("redirects to the 403 page when the role is not admin", async () => {
    getSessionMock.mockResolvedValue(adminSession({ role: "user" }));

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT:/admin/forbidden");
  });

  it("admits a plain admin", async () => {
    const session = adminSession();
    getSessionMock.mockResolvedValue(session);

    await expect(requireAdmin()).resolves.toBe(session);
  });

  it("admits a super_admin", async () => {
    const session = adminSession({ role: "super_admin" });
    getSessionMock.mockResolvedValue(session);

    await expect(requireAdmin()).resolves.toBe(session);
  });

  it("redirects to the 403 page when an admin is banned", async () => {
    getSessionMock.mockResolvedValue(adminSession({ banned: true }));

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT:/admin/forbidden");
  });
});

describe("requireSuperAdmin", () => {
  it("returns the session for a super_admin", async () => {
    const session = adminSession({ role: "super_admin" });
    getSessionMock.mockResolvedValue(session);

    await expect(requireSuperAdmin()).resolves.toBe(session);
  });

  it("redirects a plain admin to the 403 page", async () => {
    getSessionMock.mockResolvedValue(adminSession({ role: "admin" }));

    await expect(requireSuperAdmin()).rejects.toThrow("NEXT_REDIRECT:/admin/forbidden");
  });

  it("redirects a plain user to the 403 page", async () => {
    getSessionMock.mockResolvedValue(adminSession({ role: "user" }));

    await expect(requireSuperAdmin()).rejects.toThrow("NEXT_REDIRECT:/admin/forbidden");
  });

  it("redirects to login when there is no session", async () => {
    getSessionMock.mockResolvedValue(null);

    await expect(requireSuperAdmin()).rejects.toThrow("NEXT_REDIRECT:/admin/login");
  });
});
