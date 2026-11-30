import { createAccessControl } from "better-auth/plugins/access";

/**
 * Access-control statements for the admin plugin.
 *
 * These ARE consulted. The plugin's HTTP endpoints (`/admin/remove-user`,
 * `/admin/ban-user`, `/admin/create-user`, …) call `hasPermission()` against the
 * role objects below on every request; `adminMiddleware` only proves a session
 * exists and never checks `adminRoles`. `src/proxy.ts` excludes `api` from its
 * matcher, so `requireAdmin`/`requireSuperAdmin` are NOT the boundary for these
 * routes — this ACL is.
 *
 * `role().authorize()` returns `success: false` for an undeclared permission
 * name, so every name the plugin checks must appear below or it is silently
 * denied. `roles` also replaces the plugin's built-in roles outright.
 */
export const ac = createAccessControl({
  user: [
    "create",
    "list",
    "set-role",
    "ban",
    "impersonate",
    "impersonate-admins",
    "delete",
    "set-password",
    "set-email",
    "set-phone",
    "get",
    "update",
  ],
  session: ["list", "revoke", "delete"],
});

/**
 * A plain customer. Sign-up assigns this role by default, so it must be a
 * declared role or `auth.api.createUser({ role: "user" })` rejects it with
 * "not allowed to set a non-existent role value". It grants nothing.
 */
export const userRole = ac.newRole({
  user: [],
  session: [],
});

/**
 * A plain admin runs the shop and nothing else. The empty statement sets are
 * deliberate: they deny every account-management endpoint, so an `admin`
 * cannot mint accounts, delete or ban anyone (the `super_admin` included), or
 * change a role. Dashboard access is granted by `requireAdmin`, which reads the
 * role column directly and does not consult this ACL.
 */
export const adminRole = ac.newRole({
  user: [],
  session: [],
});

export const superAdminRole = ac.newRole({
  user: [
    "create",
    "list",
    "set-role",
    "ban",
    "impersonate",
    "delete",
    "set-password",
    "set-email",
    "set-phone",
    "get",
    "update",
  ],
  session: ["list", "revoke", "delete"],
});

export const roles = {
  user: userRole,
  admin: adminRole,
  super_admin: superAdminRole,
} as const;
