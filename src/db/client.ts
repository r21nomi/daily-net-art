import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { databaseEnv } from "@/lib/env";
import * as schema from "./schema";
import type { Db } from "./types";

const globalForDb = globalThis as typeof globalThis & { dailyNetArtDb?: Db };

function connect(): Db {
  const pool = new Pool({ connectionString: databaseEnv().DATABASE_URL, max: 5, connectionTimeoutMillis: 10_000 });
  pool.on("error", (error) => console.error("Idle database client error", error));
  attachDatabasePool(pool);
  return drizzle(pool, { schema });
}

/** Lazily connects, so `next build` works without a database. */
export function getDb(): Db {
  globalForDb.dailyNetArtDb ??= connect();
  return globalForDb.dailyNetArtDb;
}
