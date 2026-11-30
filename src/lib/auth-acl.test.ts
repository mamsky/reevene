import { describe, expect, it } from "vitest";

import { roles } from "@/lib/auth-acl";

/**
 * Mirrors `hasPermission()` in `better-auth/dist/plugins/admin/has-permission.mjs`:
 * split the role string on commas, and allow if any role authorizes the
 * request. Copied rather than imported because the plugin does not export it,
 * and the whole point of this test is to pin the behaviour that function
 * depends on.
 */
function hasPermission(role: string, permissions: Record<string, string[]>): boolean {
  for (const single of role.split(",")) {
    const entry = roles[single as keyof typeof roles];
    if (entry?.authorize(permissions)?.success) return true;
  }
  return false;
}

/** Every permission the admin plugin checks, taken from its `routes.mjs`. */
const PLUGIN_CHECKS: Record<string, Record<string, string[]>> = {
  "remove-user": { user: ["delete"] },
  "ban-user": { user: ["ban"] },
  "unban-user": { user: ["ban"] },
  "create-user": { user: ["create"] },
  "create-user with role": { user: ["set-role"] },
  "set-role": { user: ["set-role"] },
  "get-user": { user: ["get"] },
  "update-user": { user: ["update"] },
  "set-user-password": { user: ["set-password"] },
  "admin-update-user set-email": { user: ["set-email"] },
  "admin-update-user set-phone": { user: ["set-phone"] },
  "list-users": { user: ["list"] },
  "list-user-sessions": { session: ["list"] },
  "revoke-user-session": { session: ["revoke"] },
  "revoke-user-sessions": { session: ["revoke"] },
  impersonate: { user: ["impersonate"] },
};

describe("admin plugin access control", () => {
  it("denies a plain admin every account-management endpoint", () => {
    const allowed = Object.entries(PLUGIN_CHECKS)
      .filter(([, permissions]) => hasPermission("admin", permissions))
      .map(([name]) => name);

    expect(allowed).toEqual([]);
  });

  it("allows a super_admin every account-management endpoint", () => {
    const denied = Object.entries(PLUGIN_CHECKS)
      .filter(([, permissions]) => !hasPermission("super_admin", permissions))
      .map(([name]) => name);

    expect(denied).toEqual([]);
  });

  /**
   * The regression this pins: `super_admin` previously could not call `get-user`
   * or set a password/email/phone, because those permission names were missing
   * from the statement set and `authorize()` treats an unknown action as denied.
   */
  it("declares every permission name the plugin checks", () => {
    const declared = new Set<string>([
      ...roles.super_admin.statements.user,
      ...roles.super_admin.statements.session,
    ]);

    const required = new Set<string>(
      Object.values(PLUGIN_CHECKS).flatMap((permissions) => Object.values(permissions).flat()),
    );

    const missing = [...required].filter((action) => !declared.has(action));
    expect(missing).toEqual([]);
  });

  it("denies the plain customer role every account-management endpoint", () => {
    const allowed = Object.entries(PLUGIN_CHECKS)
      .filter(([, permissions]) => hasPermission("user", permissions))
      .map(([name]) => name);

    expect(allowed).toEqual([]);
  });

  it("does not let a plain admin escalate by combining roles", () => {
    expect(hasPermission("user,admin", { user: ["delete"] })).toBe(false);
    expect(hasPermission("admin,user", { user: ["ban"] })).toBe(false);
  });
});
