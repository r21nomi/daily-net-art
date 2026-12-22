import { asc, count, eq, getTableColumns } from "drizzle-orm";
import type { SourceInput } from "@/lib/validation";
import { sources, works, type Source } from "./schema";
import type { Db } from "./types";

export type SourceWithCount = Source & { workCount: number };

export function listSources(db: Db): Promise<SourceWithCount[]> {
  return db
    .select({ ...getTableColumns(sources), workCount: count(works.id) })
    .from(sources)
    .leftJoin(works, eq(works.sourceId, sources.id))
    .groupBy(sources.id)
    .orderBy(asc(sources.id));
}

export async function createSource(db: Db, input: SourceInput): Promise<void> {
  await db.insert(sources).values(input);
}

export async function updateSource(db: Db, id: number, input: SourceInput): Promise<boolean> {
  const updated = await db.update(sources).set(input).where(eq(sources.id, id)).returning({ id: sources.id });
  return updated.length > 0;
}

/** Works keep existing; their source simply becomes empty. */
export async function deleteSource(db: Db, id: number): Promise<void> {
  await db.delete(sources).where(eq(sources.id, id));
}
