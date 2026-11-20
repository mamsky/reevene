import "server-only";

import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { env } from "@/env";
import * as schema from "./schema";

/**
 * Single MySQL connection pool for the whole process.
 *
 * `mysql2`'s promise API is used (not the callback API) because Drizzle's
 * mysql2 driver expects `client.query()` to return promises. A *pool* is used
 * rather than a single connection: Next.js handles concurrent requests, and a
 * lone connection serialises every query behind the previous one.
 */
function createDb() {
  const pool = mysql.createPool({
    uri: env.DATABASE_URL,
    connectionLimit: 10,
    waitForConnections: true,
    enableKeepAlive: true,
    // Force UTC on the wire so `timestamp` columns round-trip deterministically.
    timezone: "Z",
    charset: "utf8mb4",
  });

  const db = drizzle({ client: pool, schema, mode: "default" });

  return { pool, db };
}

/** Inferred Drizzle client type, for helpers that accept a db/transaction. */
export type Db = ReturnType<typeof createDb>["db"];

/**
 * In development Next.js clears the module cache on every hot reload. Without
 * this cache each reload would open a fresh pool and eventually exhaust MySQL's
 * connection limit, so the pool is stashed on `globalThis` and reused.
 */
const globalForDb = globalThis as unknown as {
  __reeveneDb?: ReturnType<typeof createDb>;
};

const cached = globalForDb.__reeveneDb ?? createDb();

if (env.NODE_ENV !== "production") {
  globalForDb.__reeveneDb = cached;
}

export const pool = cached.pool;
export const db = cached.db;
