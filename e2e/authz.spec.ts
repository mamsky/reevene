import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";
import mysql from "mysql2/promise";

/**
 * End-to-end half of the T37 authorization sweep: every mutating admin route
 * must refuse a forged session cookie without changing any table.
 *
 * What this can and cannot prove, stated plainly so nobody over-reads a green
 * run: the `(admin)` layout redirects an unauthenticated visitor before a Server
 * Action body is reached, so a 303 here shows the request was rejected but says
 * nothing about the action's own `requireAdmin()` call. The action-level guard
 * is proven by `src/app/actions/authz.test.ts`, which invokes each action
 * directly and asserts it never reaches the database. This spec covers the other
 * half of the boundary: the HTTP surface leaks no mutation and no 5xx.
 *
 * Action ids come from the manifest belonging to the server actually under test.
 * A dev server (`next dev`) and a production build keep separate manifests with
 * completely different ids; posting a production id at a dev server answers 409,
 * which would make the row-count assertion meaningless.
 */

const SESSION_COOKIE = "better-auth.session_token";

type Manifest = {
  node?: Record<string, { workers?: Record<string, unknown> }>;
};

const MANIFEST_CANDIDATES = [
  [".next", "dev", "server", "server-reference-manifest.json"],
  [".next", "server", "server-reference-manifest.json"],
];

type ManifestEntry = { actionId: string; page: string };

/**
 * A dev server and a production build keep separate manifests whose action ids
 * have zero overlap, and posting the wrong id answers 409 rather than running
 * anything. So the manifest is chosen per action: the first id the running
 * server accepts is the one used for the rest of the sweep.
 */
function manifestCandidates(): ManifestEntry[] {
  const entries: ManifestEntry[] = [];
  for (const parts of MANIFEST_CANDIDATES) {
    const manifestPath = path.join(process.cwd(), ...parts);
    if (!existsSync(manifestPath)) continue;
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Manifest;
    for (const [actionId, entry] of Object.entries(manifest.node ?? {})) {
      for (const page of Object.keys(entry.workers ?? {})) {
        entries.push({ actionId, page });
      }
    }
  }
  return entries;
}

/** `app/(admin)/admin/kategori/page` -> `/admin/kategori` */
function routeForPage(page: string): string {
  return `/${page
    .replace(/^app\/\(admin\)\//, "")
    .replace(/\/page$/, "")
    .replace(/\[slug\]/g, "tentang")
    .replace(/\[id\]/g, "00000000-0000-4000-8000-000000000000")}`;
}

const MUTATION_PAGES = [
  "app/(admin)/admin/akun/page",
  "app/(admin)/admin/banner/page",
  "app/(admin)/admin/halaman/[slug]/page",
  "app/(admin)/admin/kategori/page",
  "app/(admin)/admin/kategori/[id]/page",
  "app/(admin)/admin/langkah-pesan/page",
  "app/(admin)/admin/media/page",
  "app/(admin)/admin/pengaturan/page",
  "app/(admin)/admin/produk/page",
  "app/(admin)/admin/sampah/page",
  "app/(admin)/admin/sosial/page",
] as const;

const TABLES = [
  "products",
  "categories",
  "banners",
  "orderSteps",
  "socialLinks",
  "pages",
  "siteSettings",
  "productImages",
  "productVariants",
] as const;

const CANARY_FIELDS: Record<string, string> = {
  brandName: "AUTHZ CANARY",
  tagline: "AUTHZ CANARY",
  waNumber: "628000000000",
  waMessageTemplate: "AUTHZ CANARY {brand} {product}",
  addressLine: "AUTHZ CANARY",
  email: "canary@example.com",
  phoneDisplay: "+62 812",
  seoTitle: "AUTHZ CANARY",
  seoDescription: "AUTHZ CANARY",
  name: "AUTHZ CANARY",
  label: "AUTHZ CANARY",
  title: "AUTHZ CANARY",
  bodyHtml: "<p>AUTHZ CANARY</p>",
  slug: "tentang",
  platform: "instagram",
  url: "https://example.com",
  sortOrder: "0",
  order: "00000000-0000-4000-8000-000000000000",
  id: "00000000-0000-4000-8000-000000000000",
  productId: "00000000-0000-4000-8000-000000000000",
  imageId: "00000000-0000-4000-8000-000000000000",
};

function multipartBody(actionId: string): { boundary: string; body: string } {
  const boundary = "----authz-probe";
  const parts: string[] = [];
  for (const [name, value] of Object.entries(CANARY_FIELDS)) {
    parts.push(`--${boundary}`, `Content-Disposition: form-data; name="${name}"`, "", value);
  }
  parts.push(
    `--${boundary}`,
    `Content-Disposition: form-data; name="$ACTION_ID_${actionId}"`,
    "",
    "",
  );
  parts.push(`--${boundary}--`, "");
  return { boundary, body: parts.join("\r\n") };
}

async function connection() {
  return mysql.createConnection({
    host: process.env.E2E_DB_HOST ?? "127.0.0.1",
    port: Number(process.env.E2E_DB_PORT ?? 3307),
    user: process.env.E2E_DB_USER ?? "reevee",
    password: process.env.E2E_DB_PASSWORD ?? "devpw",
    database: process.env.E2E_DB_NAME ?? "reevene",
  });
}

async function countRows(): Promise<Record<string, number>> {
  const db = await connection();
  const counts: Record<string, number> = {};
  try {
    for (const table of TABLES) {
      const [rows] = await db.query<mysql.RowDataPacket[]>(
        `SELECT COUNT(*) AS total FROM \`${table}\``,
      );
      counts[table] = Number(rows[0]?.total ?? 0);
    }
  } finally {
    await db.end();
  }
  return counts;
}

test.describe("server action authorization over http", () => {
  test("the build exposes action ids for every mutating admin page", () => {
    const entries = manifestCandidates();
    for (const page of MUTATION_PAGES) {
      expect(
        entries.filter((entry) => entry.page === page).length,
        `no action ids for ${page}`,
      ).toBeGreaterThan(0);
    }
  });

  test("a forged session cookie cannot mutate any table", async ({ request }) => {
    const before = await countRows();
    const accepted: string[] = [];
    const rejected: string[] = [];

    for (const page of MUTATION_PAGES) {
      const route = routeForPage(page);
      const ids = [
        ...new Set(
          manifestCandidates()
            .filter((entry) => entry.page === page)
            .map((entry) => entry.actionId),
        ),
      ];

      for (const actionId of ids) {
        const { boundary, body } = multipartBody(actionId);
        const response = await request.post(route, {
          headers: {
            "Content-Type": `multipart/form-data; boundary=${boundary}`,
            Cookie: `${SESSION_COOKIE}=forged-session-value`,
          },
          data: body,
          failOnStatusCode: false,
          maxRedirects: 0,
        });
        const status = response.status();
        const label = `${route} ${actionId.slice(0, 8)} -> ${status}`;

        expect(status, `${label} must not 5xx`).toBeLessThan(500);

        if (status === 409) {
          rejected.push(label);
        } else {
          accepted.push(label);
        }
      }
    }

    expect(
      accepted.length,
      `every action id was rejected as unknown, so nothing was exercised:\n${rejected.join("\n")}`,
    ).toBeGreaterThan(0);

    const after = await countRows();
    expect(after, "a forged session must not change any row count").toEqual(before);
    test.info().annotations.push({
      type: "accepted",
      description: accepted.join("\n"),
    });
  });

  test("no canary text reached the database", async () => {
    const db = await connection();
    try {
      const checks: [string, string][] = [
        ["products", "name"],
        ["categories", "name"],
        ["banners", "title"],
        ["orderSteps", "title"],
        ["socialLinks", "label"],
        ["pages", "bodyHtml"],
        ["siteSettings", "brandName"],
        ["siteSettings", "tagline"],
      ];
      for (const [table, column] of checks) {
        const [rows] = await db.query<mysql.RowDataPacket[]>(
          `SELECT COUNT(*) AS total FROM \`${table}\` WHERE \`${column}\` LIKE '%AUTHZ CANARY%'`,
        );
        expect(Number(rows[0]?.total ?? 0), `${table}.${column} was written`).toBe(0);
      }
    } finally {
      await db.end();
    }
  });
});
