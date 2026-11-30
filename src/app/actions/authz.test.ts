import { readFileSync } from "node:fs";
import path from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Proves that every mutating Server Action refuses to touch the database when
 * the caller is not an authorized admin.
 *
 * Why this runs here and not only over HTTP: `proxy.ts` and the `(admin)` layout
 * both redirect an unauthenticated visitor before a POST ever reaches an action
 * body, so an HTTP-level probe cannot tell a guarded action from an unguarded
 * one — both answer 303 to `/admin/login`. The only way to observe the action's
 * own guard is to invoke the action directly with `requireAdmin` made to throw,
 * which is exactly the redirect it performs in production.
 *
 * The DB handle is replaced with a tripwire: any `select`, `insert`, `update`
 * or `delete` during a guarded call fails the test. That makes the suite
 * non-vacuous — delete the `await requireAdmin()` line from any action below and
 * its test starts failing because the action then proceeds to the database.
 */

const REDIRECT = "NEXT_REDIRECT:/admin/login";

const dbCalls: string[] = [];

function tripwire(name: string) {
  dbCalls.push(name);
  throw new Error(`DB ACCESS WITHOUT AUTHORIZATION: ${name}`);
}

vi.mock("@/lib/session", () => ({
  requireAdmin: vi.fn(async () => {
    throw new Error(REDIRECT);
  }),
  requireSuperAdmin: vi.fn(async () => {
    throw new Error(REDIRECT);
  }),
  getSession: vi.fn(async () => null),
}));

vi.mock("@/lib/db", () => {
  const chain = (name: string) => {
    const handler: ProxyHandler<Record<string, unknown>> = {
      get: (_target, prop) => {
        if (prop === "then") return undefined;
        return () => tripwire(`${name}.${String(prop)}`);
      },
    };
    return new Proxy({}, handler);
  };

  return {
    db: {
      select: () => tripwire("select"),
      insert: () => tripwire("insert"),
      update: () => tripwire("update"),
      delete: () => tripwire("delete"),
      transaction: () => tripwire("transaction"),
      query: chain("query"),
      execute: () => tripwire("execute"),
    },
  };
});

vi.mock("@/lib/audit", () => ({ recordAudit: vi.fn(async () => undefined) }));
vi.mock("@/lib/media", () => ({ deleteMedia: vi.fn(async () => undefined) }));
vi.mock("@/lib/upload", () => ({
  processUpload: vi.fn(),
  UploadError: class UploadError extends Error {},
}));
// Importing the real module builds a Better Auth instance (crypto keys, a
// drizzle adapter, plugin registration) at module scope, which took ~5s on a
// cold graph and pushed the first account.* case past the default test timeout.
// No case below reaches these calls: requireAdmin throws first.
vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      changePassword: vi.fn(async () => undefined),
      revokeSessions: vi.fn(async () => undefined),
      revokeOtherSessions: vi.fn(async () => undefined),
      setPassword: vi.fn(async () => undefined),
    },
    $context: Promise.resolve({
      internalAdapter: {
        deleteSessions: vi.fn(async () => undefined),
        updateUser: vi.fn(async () => undefined),
      },
    }),
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

function form(entries: Record<string, string> = {}): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
}

const IDLE = { status: "idle" } as never;

type Mutation = {
  /** Module path relative to `src/app/actions`. */
  module: string;
  /** Exported function name. */
  name: string;
  /** How to invoke it: form actions take (state, formData). */
  kind: "form" | "bare";
};

/**
 * Every mutating export, in file order. Kept as data rather than as one test per
 * action so a new action that is not registered here is caught by the coverage
 * assertion below instead of being silently skipped.
 */
const MUTATIONS: Mutation[] = [
  { module: "account", name: "changePassword", kind: "form" },
  { module: "account", name: "revokeAllSessions", kind: "bare" },
  { module: "banners", name: "createBanner", kind: "form" },
  { module: "banners", name: "updateBanner", kind: "form" },
  { module: "banners", name: "deleteBanner", kind: "form" },
  { module: "banners", name: "reorderBanners", kind: "form" },
  { module: "categories", name: "createCategory", kind: "form" },
  { module: "categories", name: "updateCategory", kind: "form" },
  { module: "categories", name: "deleteCategory", kind: "form" },
  { module: "media", name: "deleteMediaEntry", kind: "form" },
  { module: "order-steps", name: "createStep", kind: "form" },
  { module: "users", name: "createUserAccount", kind: "form" },
  { module: "users", name: "updateUserAccount", kind: "form" },
  { module: "users", name: "resetUserPassword", kind: "form" },
  { module: "order-steps", name: "updateStep", kind: "form" },
  { module: "order-steps", name: "deleteStep", kind: "form" },
  { module: "order-steps", name: "reorderSteps", kind: "form" },
  { module: "pages", name: "updatePage", kind: "form" },
  { module: "products", name: "createProduct", kind: "form" },
  { module: "products", name: "updateProduct", kind: "form" },
  { module: "products", name: "setPrimaryImage", kind: "form" },
  { module: "products", name: "deleteProductImage", kind: "form" },
  { module: "products", name: "reorderImages", kind: "form" },
  { module: "products", name: "deleteProduct", kind: "form" },
  { module: "products", name: "restoreProduct", kind: "form" },
  { module: "products", name: "purgeProduct", kind: "form" },
  { module: "settings", name: "updateSiteSettings", kind: "form" },
  { module: "settings", name: "uploadLogo", kind: "form" },
  { module: "socials", name: "createSocial", kind: "form" },
  { module: "socials", name: "updateSocial", kind: "form" },
  { module: "socials", name: "deleteSocial", kind: "form" },
  { module: "socials", name: "reorderSocials", kind: "form" },
];

/** Mutations that legitimately do not call `requireAdmin`. */
const GUARD_EXEMPT = new Set(["auth.signOut"]);

describe("server action authorization", () => {
  // The first case that touches each module pays for its cold Vite transform,
  // and under a full-suite run that can exceed the 5s default even though the
  // action itself returns in milliseconds. This bounds import cost, not the
  // assertion: a missing guard still fails immediately on the DB tripwire.
  vi.setConfig({ testTimeout: 20000 });

  beforeEach(() => {
    dbCalls.length = 0;
  });

  it("registers every mutating export found in the source", () => {
    const dir = path.join(process.cwd(), "src", "app", "actions");
    const found: string[] = [];

    for (const mutation of MUTATIONS) {
      const source = readFileSync(path.join(dir, `${mutation.module}.ts`), "utf8");
      expect(
        source.includes(`export async function ${mutation.name}(`),
        `${mutation.module}.ts no longer exports ${mutation.name}`,
      ).toBe(true);
    }

    for (const file of new Set(MUTATIONS.map((m) => m.module))) {
      const source = readFileSync(path.join(dir, `${file}.ts`), "utf8");
      const exports = [...source.matchAll(/^export async function ([A-Za-z0-9_]+)/gm)].map(
        (match) => match[1],
      );
      for (const name of exports) {
        const key = `${file}.${name}`;
        if (GUARD_EXEMPT.has(key)) continue;
        if (READ_ONLY.has(key)) continue;
        if (!MUTATIONS.some((m) => m.module === file && m.name === name)) {
          found.push(key);
        }
      }
    }

    expect(
      found,
      "these exports are neither registered as mutations nor listed as read-only",
    ).toEqual([]);
  });

  for (const mutation of MUTATIONS) {
    const key = `${mutation.module}.${mutation.name}`;

    it(`${key} refuses to reach the database without an admin session`, async () => {
      const mod = await loadModule(mutation.module);
      const action = mod[mutation.name];
      expect(typeof action, `${key} is not exported`).toBe("function");

      const payload = form({
        id: "00000000-0000-4000-8000-000000000000",
        productId: "00000000-0000-4000-8000-000000000000",
        imageId: "00000000-0000-4000-8000-000000000000",
        key: "32/00000000-0000-4000-8000-000000000000.webp",
        order: "00000000-0000-4000-8000-000000000000",
        slug: "tentang",
        title: "AUTHZ CANARY",
        name: "AUTHZ CANARY",
        label: "AUTHZ CANARY",
        bodyHtml: "<p>AUTHZ CANARY</p>",
        brandName: "AUTHZ CANARY",
        waNumber: "628000000000",
        waMessageTemplate: "Halo {brand} {product}",
        platform: "instagram",
        url: "https://example.com",
        sortOrder: "0",
        currentPassword: "x",
        newPassword: "y",
        confirmPassword: "y",
        password: "x",
      });

      const invocation =
        mutation.kind === "bare"
          ? (action as () => Promise<unknown>)()
          : (action as (state: unknown, data: FormData) => Promise<unknown>)(IDLE, payload);

      await expect(invocation, `${key} did not redirect`).rejects.toThrow(/NEXT_REDIRECT/);

      expect(
        dbCalls,
        `${key} reached the database before authorizing: ${dbCalls.join(", ")}`,
      ).toEqual([]);
    });
  }
});

/**
 * The action modules are loaded dynamically and every one has a different
 * signature, so the test treats them uniformly: a form action takes
 * `(state, formData)`, a bare action takes nothing.
 */
type ActionFn = (...args: [never, FormData] | []) => Promise<unknown>;

/** Exports that are read-only or not admin-guarded, with the reason. */
const READ_ONLY = new Set([
  "auth.signOut",
  "pages.previewPageHtml",
  "products.listProducts",
  "products.listCategoryOptions",
  "products.getProductForEdit",
  "products.listTrashedProducts",
]);

/**
 * Vite cannot statically analyse a template-literal import, so the module map is
 * spelled out. Listing it here also means a new action file has to be added
 * deliberately rather than being pulled in by a glob.
 */
const MODULES = {
  account: () => import("@/app/actions/account"),
  banners: () => import("@/app/actions/banners"),
  categories: () => import("@/app/actions/categories"),
  media: () => import("@/app/actions/media"),
  "order-steps": () => import("@/app/actions/order-steps"),
  pages: () => import("@/app/actions/pages"),
  products: () => import("@/app/actions/products"),
  settings: () => import("@/app/actions/settings"),
  socials: () => import("@/app/actions/socials"),
  users: () => import("@/app/actions/users"),
} as const;

async function loadModule(name: string): Promise<Record<string, ActionFn>> {
  const loader = MODULES[name as keyof typeof MODULES];
  if (!loader) throw new Error(`unknown action module: ${name}`);
  return (await loader()) as unknown as Record<string, ActionFn>;
}
