import { and, asc, desc, eq, getTableColumns, gte, ne, sql } from "drizzle-orm";
import type { WorkInput } from "@/lib/validation";
import { dailyPicks, sources, thumbnails, works, type ThumbnailOrigin, type Work } from "./schema";
import type { Db } from "./types";

/** `thumbnailAt` is when the image last changed; both thumbnail fields are null while there is none. */
export type WorkWithSource = Work & { sourceName: string | null; thumbnailAt: Date | null; thumbnailOrigin: ThumbnailOrigin | null };

/** What a work row is joined with. Needs left joins on `sources` and `thumbnails`. */
export const workExtras = { sourceName: sources.name, thumbnailAt: thumbnails.updatedAt, thumbnailOrigin: thumbnails.origin };

const columns = { ...getTableColumns(works), ...workExtras };

const selectWorks = (db: Db) =>
  db
    .select(columns)
    .from(works)
    .leftJoin(sources, eq(works.sourceId, sources.id))
    .leftJoin(thumbnails, eq(thumbnails.workId, works.id));

export function listPublishedWorks(db: Db): Promise<WorkWithSource[]> {
  return selectWorks(db).where(eq(works.published, true)).orderBy(asc(works.id));
}

export function listAllWorks(db: Db): Promise<WorkWithSource[]> {
  return selectWorks(db).orderBy(desc(works.id));
}

export async function getWork(db: Db, id: number): Promise<WorkWithSource | null> {
  const [row] = await selectWorks(db).where(eq(works.id, id));
  return row ?? null;
}

export async function getRandomWorkId(db: Db, excludeId?: number): Promise<number | null> {
  const [row] = await db
    .select({ id: works.id })
    .from(works)
    .where(and(eq(works.published, true), excludeId ? ne(works.id, excludeId) : undefined))
    .orderBy(sql`random()`)
    .limit(1);
  return row?.id ?? null;
}

export async function createWork(db: Db, input: WorkInput): Promise<number> {
  const [row] = await db.insert(works).values(input).returning({ id: works.id });
  if (!row) throw new Error("Insert returned no row");
  return row.id;
}

/** Unpublishing also frees today's and future slots; past days stay as history. */
export async function updateWork(db: Db, id: number, input: WorkInput, today: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(works)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(works.id, id))
      .returning({ id: works.id });
    if (!input.published) {
      await tx.delete(dailyPicks).where(and(eq(dailyPicks.workId, id), gte(dailyPicks.date, today)));
    }
    return updated.length > 0;
  });
}

/** Today's and future slots are freed; past days stay, without a work. */
export async function deleteWork(db: Db, id: number, today: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(dailyPicks).where(and(eq(dailyPicks.workId, id), gte(dailyPicks.date, today)));
    await tx.delete(works).where(eq(works.id, id));
  });
}
