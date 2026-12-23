import { beforeEach, describe, expect, it } from "vitest";
import { addDrafts, urlKey } from "@/db/drafts";
import { getDailyWork } from "@/db/picks";
import { createSource, listSources } from "@/db/sources";
import type { Db } from "@/db/types";
import { createWork, getWork, listAllWorks, listPublishedWorks } from "@/db/works";
import { START_DATE } from "@/lib/dates";
import { draftsSchema, MAX_DRAFTS, type DraftInput } from "@/lib/drafts";
import { createTestDb, workInput } from "./db";

let db: Db;
beforeEach(async () => { db = await createTestDb(); });

const draft = (over: Partial<DraftInput> = {}): DraftInput => ({
  url: "https://example.com/new", title: "New", artist: "", year: "", kind: "look",
  description: "説明", source: { name: "Web Curios", url: "https://webcurios.co.uk/" }, note: "候補", ...over,
});

describe("draft input", () => {
  it("accepts a valid list and fills in the optional fields", () => {
    const [item] = draftsSchema.parse([
      { url: "https://a.example", title: "A", kind: "touch", description: "説明", source: { name: "S" } },
    ]);
    expect(item).toMatchObject({ artist: "", year: "", note: "", source: { name: "S", url: "" } });
  });

  it("rejects bad values, unknown keys and lists that are empty or too long", () => {
    const valid = draft();
    expect(draftsSchema.safeParse([{ ...valid, url: "javascript:alert(1)" }]).success).toBe(false);
    expect(draftsSchema.safeParse([{ ...valid, description: " " }]).success).toBe(false);
    expect(draftsSchema.safeParse([{ ...valid, published: true }]).success).toBe(false);
    expect(draftsSchema.safeParse([]).success).toBe(false);
    expect(draftsSchema.safeParse(Array.from({ length: MAX_DRAFTS + 1 }, () => valid)).success).toBe(false);
  });
});

describe("url key", () => {
  it("ignores the scheme, www and a trailing slash, but not the path, query or hash", () => {
    expect(urlKey("http://www.Example.com/")).toBe(urlKey("https://example.com"));
    expect(urlKey("https://example.com/a/")).toBe(urlKey("https://example.com/a"));
    expect(urlKey("https://example.com/a")).not.toBe(urlKey("https://example.com/b"));
    expect(urlKey("https://example.com/?w=1")).not.toBe(urlKey("https://example.com/?w=2"));
    expect(urlKey("https://example.com/#1")).not.toBe(urlKey("https://example.com/#2"));
  });
});

describe("adding drafts", () => {
  it("never publishes them, so they are not picked for a day", async () => {
    const [result] = await addDrafts(db, [draft()]);
    expect(result).toMatchObject({ url: "https://example.com/new", status: "added" });
    expect(await getWork(db, result?.id ?? 0)).toMatchObject({ published: false, note: "候補", sourceName: "Web Curios" });
    expect(await listPublishedWorks(db)).toEqual([]);
    expect(await getDailyWork(db, START_DATE)).toBeNull();
  });

  it("skips a url that is registered already, published or not, and repeats in the list", async () => {
    await createWork(db, workInput({ url: "http://www.example.com/new/", published: false }));
    const results = await addDrafts(db, [draft(), draft({ url: "https://b.example" }), draft({ url: "https://b.example/" })]);
    expect(results.map((r) => r.status)).toEqual(["duplicate", "added", "duplicate"]);
    expect(await listAllWorks(db)).toHaveLength(2);
  });

  it("keeps to four works per named artist", async () => {
    for (const n of [1, 2, 3]) await createWork(db, workInput({ url: `https://a.example/${n}`, artist: "Ann Lee" }));
    const results = await addDrafts(db, [4, 5].map((n) => draft({ url: `https://a.example/${n}`, artist: "ann lee" })));
    expect(results.map((r) => r.status)).toEqual(["added", "artist-limit"]);
    const unnamed = await addDrafts(db, [6, 7, 8, 9, 10].map((n) => draft({ url: `https://a.example/${n}` })));
    expect(unnamed.every((r) => r.status === "added")).toBe(true);
  });

  it("reuses a source by name, and creates it only when a draft needs it", async () => {
    await createSource(db, { name: "Web Curios", url: "https://kept.example/" });
    await createWork(db, workInput({ url: "https://b.example" }));
    await addDrafts(db, [draft(), draft({ url: "https://b.example", source: { name: "Unused", url: "" } }),
      draft({ url: "https://c.example", source: { name: "Naive Weekly", url: "https://www.naiveweekly.com/" } })]);
    const sources = await listSources(db);
    expect(sources.map((s) => [s.name, s.url])).toEqual([
      ["Web Curios", "https://kept.example/"],
      ["Naive Weekly", "https://www.naiveweekly.com/"],
    ]);
  });
});
