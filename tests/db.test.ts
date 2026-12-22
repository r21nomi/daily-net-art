import { beforeEach, describe, expect, it } from "vitest";
import { isUniqueViolation } from "@/db/errors";
import { clearAttempts, MAX_ATTEMPTS, registerAttempt } from "@/db/login-attempts";
import { getDailyWork, getDailyWorks, getRecentWorks, listScheduled, cancelPick, schedulePick } from "@/db/picks";
import { seed } from "@/db/seed";
import seedWorks from "@/db/seed-data.json";
import { createSource, deleteSource, listSources, updateSource } from "@/db/sources";
import type { Db } from "@/db/types";
import { createWork, deleteWork, getRandomWorkId, getWork, listAllWorks, listPublishedWorks, updateWork } from "@/db/works";
import { addDays, START_DATE } from "@/lib/dates";
import { createTestDb, workInput } from "./db";

let db: Db;
beforeEach(async () => { db = await createTestDb(); });

const addWorks = async (n: number) => {
  const ids: number[] = [];
  for (let i = 0; i < n; i++) ids.push(await createWork(db, workInput({ url: `https://example.com/${i}`, title: `W${i}` })));
  return ids;
};

describe("works", () => {
  it("creates, edits and deletes", async () => {
    const id = await createWork(db, workInput());
    expect(await updateWork(db, id, workInput({ title: "B" }), START_DATE)).toBe(true);
    expect((await getWork(db, id))?.title).toBe("B");
    await deleteWork(db, id, START_DATE);
    expect(await getWork(db, id)).toBeNull();
    expect(await updateWork(db, id, workInput(), START_DATE)).toBe(false);
  });

  it("reports a duplicate url as a unique violation", async () => {
    await createWork(db, workInput());
    const error = await createWork(db, workInput()).catch((e: unknown) => e);
    expect(isUniqueViolation(error)).toBe(true);
    expect(isUniqueViolation(new Error("other"))).toBe(false);
    expect(isUniqueViolation("x")).toBe(false);
  });

  it("hides unpublished works from the site and from random", async () => {
    const id = await createWork(db, workInput());
    const hidden = await createWork(db, workInput({ url: "https://example.com/b", published: false }));
    expect((await listPublishedWorks(db)).map((w) => w.id)).toEqual([id]);
    expect((await listAllWorks(db)).map((w) => w.id)).toEqual([hidden, id]);
    expect(await getRandomWorkId(db)).toBe(id);
    expect(await getRandomWorkId(db, id)).toBeNull();
  });
});

describe("daily picks", () => {
  it("shows every work once before repeating, and keeps answers stable", async () => {
    await addWorks(5);
    const cycle = await getDailyWorks(db, START_DATE, addDays(START_DATE, 4));
    expect(new Set(cycle.map((p) => p.work.id)).size).toBe(5);
    expect(await getDailyWorks(db, START_DATE, addDays(START_DATE, 4))).toEqual(cycle);
    const sixth = await getDailyWork(db, addDays(START_DATE, 5));
    expect(sixth?.work.id).toBe(cycle.at(-1)?.work.id);
  });

  it("does not change history when works are added", async () => {
    await addWorks(2);
    const before = await getDailyWork(db, START_DATE);
    const added = await createWork(db, workInput({ url: "https://example.com/new" }));
    await getDailyWork(db, addDays(START_DATE, 1));
    expect(await getDailyWork(db, START_DATE)).toEqual(before);
    const third = await getDailyWorks(db, START_DATE, addDays(START_DATE, 2));
    expect(third.map((p) => p.work.id)).toContain(added);
  });

  it("survives simultaneous first visits", async () => {
    await addWorks(5);
    const all = await Promise.all(Array.from({ length: 5 }, () => getDailyWork(db, START_DATE)));
    expect(new Set(all.map((p) => p?.work.id)).size).toBe(1);
  });

  it("starts at the launch day and copes with an empty collection", async () => {
    expect(await getDailyWork(db, START_DATE)).toBeNull();
    await addWorks(1);
    expect(await getDailyWork(db, addDays(START_DATE, -1))).toBeNull();
    expect((await getRecentWorks(db, addDays(START_DATE, 1), 14)).map((p) => p.date)).toEqual([addDays(START_DATE, 1), START_DATE]);
  });

  it("schedules, overrides and cancels a day", async () => {
    const [a, b] = await addWorks(2) as [number, number];
    const day = addDays(START_DATE, 3);
    expect(await schedulePick(db, day, a)).toBe(true);
    expect(await schedulePick(db, day, b)).toBe(true);
    expect((await listScheduled(db, START_DATE)).map((s) => s.workId)).toEqual([b]);
    await cancelPick(db, day, START_DATE);
    expect(await listScheduled(db, START_DATE)).toEqual([]);
    const hidden = await createWork(db, workInput({ published: false }));
    expect(await schedulePick(db, day, hidden)).toBe(false);
  });

  it("cancelling today picks a different work", async () => {
    await addWorks(3);
    const before = await getDailyWork(db, START_DATE);
    await cancelPick(db, START_DATE, START_DATE);
    const after = await getDailyWork(db, START_DATE);
    expect(after).not.toBeNull();
    expect(after?.work.id).not.toBe(before?.work.id);
  });

  it("never gives a deleted work's past day to another work", async () => {
    const [a] = await addWorks(3) as [number];
    const day = addDays(START_DATE, 1);
    await schedulePick(db, START_DATE, a);
    await schedulePick(db, day, a);
    await deleteWork(db, a, day);
    expect(await getDailyWork(db, START_DATE)).toBeNull();
    expect((await getDailyWork(db, day))?.work.id).not.toBe(a);
    expect((await getRecentWorks(db, day, 14)).map((p) => p.date)).toEqual([day]);
  });

  it("gives different works to days filled at the same moment", async () => {
    await addWorks(3);
    await getDailyWorks(db, START_DATE, addDays(START_DATE, 2));
    const [x, y] = await Promise.all([3, 4].map((n) => getDailyWork(db, addDays(START_DATE, n))));
    expect(x?.work.id).not.toBe(y?.work.id);
  });

  it("unpublishing replaces today but keeps the past", async () => {
    const [a] = await addWorks(3) as [number];
    const day = addDays(START_DATE, 1);
    await schedulePick(db, START_DATE, a);
    await schedulePick(db, day, a);
    await updateWork(db, a, workInput({ url: "https://example.com/0", published: false }), day);
    expect((await getDailyWork(db, START_DATE))?.work.id).toBe(a);
    expect((await getDailyWork(db, day))?.work.id).not.toBe(a);
  });
});

describe("sources", () => {
  it("creates, edits, counts, and keeps works on delete", async () => {
    await createSource(db, { name: "S", url: "" });
    const id = (await listSources(db))[0]!.id;
    const work = await createWork(db, workInput({ sourceId: id }));
    expect(await updateSource(db, id, { name: "T", url: "https://t.example" })).toBe(true);
    expect((await listSources(db))[0]).toMatchObject({ name: "T", workCount: 1 });
    expect((await getWork(db, work))?.sourceName).toBe("T");
    await deleteSource(db, id);
    expect(await getWork(db, work)).toMatchObject({ sourceId: null, sourceName: null });
    expect(await updateSource(db, id, { name: "T", url: "" })).toBe(false);
  });
});

describe("login attempts", () => {
  it("blocks after the limit, per client, until the window passes or login succeeds", async () => {
    const now = new Date("2026-12-22T00:00:00Z");
    for (let i = 0; i < MAX_ATTEMPTS; i++) expect(await registerAttempt(db, "a", now)).toBe(true);
    expect(await registerAttempt(db, "a", now)).toBe(false);
    expect(await registerAttempt(db, "b", now)).toBe(true);
    expect(await registerAttempt(db, "a", new Date(now.getTime() + 16 * 60_000))).toBe(true);
    await clearAttempts(db, "a");
    expect(await registerAttempt(db, "a", now)).toBe(true);
  });
});

describe("seed", () => {
  it("fills an empty database once and never undoes edits", async () => {
    expect(await seed(db)).toEqual({ inserted: seedWorks.length });
    expect(await listPublishedWorks(db)).toHaveLength(seedWorks.length);
    expect((await listAllWorks(db)).every((w) => w.sourceName)).toBe(true);
    expect((await getDailyWork(db, START_DATE))?.work.title).toBe("Silk");
    const id = (await listAllWorks(db))[0]!.id;
    await deleteWork(db, id, START_DATE);
    expect(await seed(db)).toEqual({ inserted: 0 });
    expect(await getWork(db, id)).toBeNull();
  });

  it("keeps the collection balanced: no artist has more than four works", () => {
    const names = seedWorks.map((w) => w.artist).filter(Boolean);
    const overLimit = [...new Set(names)].filter((name) => names.filter((n) => n === name).length > 4);
    expect(overLimit).toEqual([]);
  });

  it("lists each url once", () => {
    expect(new Set(seedWorks.map((w) => w.url)).size).toBe(seedWorks.length);
  });
});
