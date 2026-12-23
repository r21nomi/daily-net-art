import { and, asc, between, eq, getTableColumns, gte, sql } from "drizzle-orm";
import { addDays, dateRange, START_DATE } from "@/lib/dates";
import { dailyPicks, sources, thumbnails, works } from "./schema";
import type { Db } from "./types";
import { workExtras, type WorkWithSource } from "./works";

export type DailyWork = { date: string; work: WorkWithSource };
type Pick = { date: string; work: WorkWithSource | null };

/** Any constant works, as long as nothing else locks on it. */
const ASSIGN_LOCK = 20261222;

async function findPicks(db: Db, from: string, to: string): Promise<Pick[]> {
  const rows = await db
    .select({ date: dailyPicks.date, work: getTableColumns(works), ...workExtras })
    .from(dailyPicks)
    .leftJoin(works, eq(dailyPicks.workId, works.id))
    .leftJoin(sources, eq(works.sourceId, sources.id))
    .leftJoin(thumbnails, eq(thumbnails.workId, works.id))
    .where(between(dailyPicks.date, from, to))
    .orderBy(asc(dailyPicks.date));
  return rows.map(({ date, work, ...extras }) => ({ date, work: work && { ...work, ...extras } }));
}

/**
 * Picks the published work that was shown longest ago (never-shown first), so
 * nothing repeats until every work has had its day. Ties are shuffled by a
 * hash of work and date. Must run while holding the assign lock.
 */
async function insertPick(db: Db, date: string, excludeWorkId: number | null = null): Promise<void> {
  await db.execute(sql`
    insert into daily_picks (date, work_id)
    select ${date}::date, w.id
    from works w
    left join (select work_id, max(date) as last_date from daily_picks group by work_id) p on p.work_id = w.id
    where w.published and w.id is distinct from ${excludeWorkId}::integer
    order by p.last_date asc nulls first, md5(w.id::text || ':' || ${date}::text)
    limit 1
    on conflict (date) do nothing
  `);
}

/** Serialised, so that two days filled at the same moment never get the same work. */
function withAssignLock(db: Db, run: (tx: Db) => Promise<void>): Promise<void> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${ASSIGN_LOCK})`);
    await run(tx);
  });
}

/** Returns the works for a span of days (newest first), assigning any missing day. */
export async function getDailyWorks(db: Db, from: string, to: string): Promise<DailyWork[]> {
  const start = from < START_DATE ? START_DATE : from;
  if (start > to) return [];
  const existing = await findPicks(db, start, to);
  const known = new Set(existing.map((p) => p.date));
  const missing = dateRange(start, to).filter((d) => !known.has(d));
  if (missing.length > 0) {
    await withAssignLock(db, async (tx) => {
      // One at a time: each choice depends on the previous ones.
      for (const date of missing) await insertPick(tx, date);
    });
  }
  const picks = missing.length > 0 ? await findPicks(db, start, to) : existing;
  return picks.filter((p): p is DailyWork => p.work !== null).toReversed();
}

export async function getDailyWork(db: Db, date: string): Promise<DailyWork | null> {
  const [pick] = await getDailyWorks(db, date, date);
  return pick ?? null;
}

export const getRecentWorks = (db: Db, today: string, days: number) =>
  getDailyWorks(db, addDays(today, 1 - days), today);

/** Already decided days from `from` on, without assigning new ones. */
export async function listScheduled(db: Db, from: string): Promise<{ date: string; workId: number; title: string }[]> {
  return db
    .select({ date: dailyPicks.date, workId: works.id, title: works.title })
    .from(dailyPicks)
    .innerJoin(works, eq(dailyPicks.workId, works.id))
    .where(gte(dailyPicks.date, from))
    .orderBy(asc(dailyPicks.date));
}

/** Pins a published work to a day. Returns false when the work is missing or unpublished. */
export async function schedulePick(db: Db, date: string, workId: number): Promise<boolean> {
  const [work] = await db
    .select({ id: works.id })
    .from(works)
    .where(and(eq(works.id, workId), eq(works.published, true)));
  if (!work) return false;
  await db
    .insert(dailyPicks)
    .values({ date, workId })
    .onConflictDoUpdate({ target: dailyPicks.date, set: { workId } });
  return true;
}

/** Frees a future day, or gives today a different work straight away. */
export async function cancelPick(db: Db, date: string, today: string): Promise<void> {
  await withAssignLock(db, async (tx) => {
    const [removed] = await tx.delete(dailyPicks).where(eq(dailyPicks.date, date)).returning();
    if (removed && date === today) await insertPick(tx, date, removed.workId);
  });
}
