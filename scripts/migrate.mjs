import "dotenv/config";
import { readFileSync } from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";

const MIGRATIONS_FOLDER = "./drizzle";
const MIGRATIONS_TABLE = "__drizzle_migrations";

function fail(message) {
  console.error(`migrate: ${message}`);
  process.exitCode = 1;
}

async function readAppliedHashes(pool) {
  try {
    const [rows] = await pool.query(
      `SELECT hash FROM \`${MIGRATIONS_TABLE}\` ORDER BY created_at ASC`,
    );
    return new Set(rows.map((row) => row.hash));
  } catch (error) {
    if (error && (error.code === "ER_NO_SUCH_TABLE" || error.errno === 1146)) {
      return new Set();
    }
    throw error;
  }
}

function readTags(folder) {
  const journalPath = path.join(folder, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8"));
  return new Map(journal.entries.map((entry) => [entry.when, entry.tag]));
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    fail("DATABASE_URL is not set");
    return;
  }

  const folder = path.resolve(MIGRATIONS_FOLDER);
  const migrations = readMigrationFiles({ migrationsFolder: folder });
  const tags = readTags(folder);

  const pool = mysql.createPool({
    uri: url,
    connectionLimit: 1,
    waitForConnections: true,
    timezone: "Z",
    charset: "utf8mb4",
  });

  try {
    const appliedBefore = await readAppliedHashes(pool);
    const pending = migrations.filter((m) => !appliedBefore.has(m.hash));

    if (pending.length === 0) {
      console.log(`migrate: up to date, ${appliedBefore.size} migration(s) already applied`);
    } else {
      for (const migration of pending) {
        const tag = tags.get(migration.folderMillis) ?? `hash:${migration.hash}`;
        console.log(`migrate: applying ${tag}`);
      }
    }

    const db = drizzle(pool);
    await migrate(db, { migrationsFolder: folder, migrationsTable: MIGRATIONS_TABLE });

    const appliedAfter = await readAppliedHashes(pool);
    console.log(
      `migrate: done, ${appliedAfter.size} migration(s) applied, ${pending.length} new this run`,
    );
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
    if (error instanceof Error && error.cause instanceof Error) {
      console.error(`migrate: cause: ${error.cause.message}`);
    }
  } finally {
    await pool.end();
  }
}

await main();
