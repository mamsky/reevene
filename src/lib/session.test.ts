import { beforeEach, describe, expect, it, vi } from "vitest";

const getSessionMock = vi.fn();
const cookiesMock = vi.fn();
const redirectMock = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT:${path}`);
});

vi.mock("@/lib/auth", () => ({
  auth: {
    api: { getSession: getSessionMock },
    $context: Promise.resolve({
      createAuthCookie: (name: string) => ({ name: `better-auth.${name}` }),
    }),
  },
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
  cookies: cookiesMock,
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

const { requireAdmin } = await import("@/lib/session");

function adminSession(overrides: Record<string, unknown> = {}) {
  return {
    session: { id: "s1", token: "t1", userId: "u1" },
    user: {
      id: "u1",
      email: "admin@reevene.local",
      role: "admin",
      twoFactorEnabled: true,
      ...overrides,
    },
  };
}

function cookieStore(names: string[] = []) {
  return { has: (name: string) => names.includes(name) };
}

beforeEach(() => {
  getSessionMock.mockReset();
  redirectMock.mockClear();
  cookiesMock.mockReset();
  cookiesMock.mockResolvedValue(cookieStore());
});

describe("requireAdmin", () => {
  it("redirects to login when there is no session", async () => {
    getSessionMock.mockResolvedValue(null);

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT:/admin/login");
  });

  it("redirects to the 2fa challenge when the namespaced two-factor cookie is pending", async () => {
    getSessionMock.mockResolvedValue(null);
    cookiesMock.mockResolvedValue(cookieStore(["better-auth.two_factor"]));

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT:/admin/2fa");
  });

  it("ignores an unprefixed two_factor cookie", async () => {
    getSessionMock.mockResolvedValue(null);
    cookiesMock.mockResolvedValue(cookieStore(["two_factor"]));

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT:/admin/login");
  });

  it("redirects to the 403 page when the role is not admin", async () => {
    getSessionMock.mockResolvedValue(adminSession({ role: "user" }));

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT:/admin/forbidden");
  });

  it("redirects to the 403 page when an admin is banned", async () => {
    getSessionMock.mockResolvedValue(adminSession({ banned: true }));

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT:/admin/forbidden");
  });

  it("still rejects a banned user whose session is otherwise valid", async () => {
    const session = adminSession({ banned: true, role: "admin", twoFactorEnabled: true });
    getSessionMock.mockResolvedValue(session);

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT:/admin/forbidden");
    await expect(requireAdmin({ allowUnenrolled: true })).rejects.toThrow(
      "NEXT_REDIRECT:/admin/forbidden",
    );
  });

  it("redirects to 2fa setup when the admin has not enrolled", async () => {
    getSessionMock.mockResolvedValue(adminSession({ twoFactorEnabled: false }));

    await expect(requireAdmin()).rejects.toThrow(
      "NEXT_REDIRECT:/admin/2fa/setup",
    );
  });

  it("does not redirect an unenrolled admin when allowUnenrolled is true", async () => {
    const session = adminSession({ twoFactorEnabled: false });
    getSessionMock.mockResolvedValue(session);

    await expect(requireAdmin({ allowUnenrolled: true })).resolves.toBe(session);
  });

  it("returns the session for a fully enrolled admin", async () => {
    const session = adminSession();
    getSessionMock.mockResolvedValue(session);

    await expect(requireAdmin()).resolves.toBe(session);
  });
});
