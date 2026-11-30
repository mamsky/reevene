/**
 * Empties every content table, leaving accounts and sessions alone.
 *
 * `e2e/graceful-empty.spec.ts` asserts that a site with no content still
 * renders — no 500s, no `undefined`/`NaN` in the DOM, friendly empty states.
 * That is the opposite precondition from every other spec, which needs the
 * seeded catalogue, so the two groups run as separate commands:
 *
 *   npm run test:e2e          # seeded catalogue
 *   npm run test:e2e:empty    # empties the content tables, then runs that spec
 *
 * Restore afterwards with `npm run db:seed`. `siteSettings` is emptied too,
 * because the map/contact assertions depend on the fallback row being used.
 */
import "dotenv/config";

import mysql from "mysql2/promise";

const CONTENT_TABLES = [
  "banners",
  "products",
  "categories",
  "pages",
  "orderSteps",
  "socialLinks",
  "siteSettings",
];

const connection = await mysql.createConnection(process.env.DATABASE_URL);

for (const table of CONTENT_TABLES) {
  const [result] = await connection.query(`DELETE FROM ${table}`);
  console.log(`empty-db: ${table} — ${result.affectedRows} row(s) deleted`);
}

await connection.end();
console.log("empty-db: done");
