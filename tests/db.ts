import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/db/schema";
import type { WorkInput } from "@/lib/validation";

/** An in-memory Postgres with the real migrations applied. */
export async function createTestDb() {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  return db;
}

export const workInput = (over: Partial<WorkInput> = {}): WorkInput => ({
  url: "https://example.com/a", title: "A", artist: "", year: "", kind: "look",
  description: "", sourceId: null, published: true, note: "", ...over,
});
