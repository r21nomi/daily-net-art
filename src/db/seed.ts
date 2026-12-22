import { eq } from "drizzle-orm";
import { z } from "zod";
import { START_DATE } from "../lib/dates";
import { dailyPicks, sources, works, workKind } from "./schema";
import rawWorks from "./seed-data.json";
import type { Db } from "./types";

const TINY_AWARDS = "https://tinyawards.net";

const SEED_SOURCES: Record<string, { name: string; url: string }> = {
  R: { name: "Rafaël Rozendaal のウェブサイト作品一覧", url: "https://www.newrafael.com/internet" },
  C: { name: "Rhizome Net Art Anthology ほか、ネットアートの定番", url: "https://anthology.rhizome.org" },
  N: { name: "neal.fun", url: "https://neal.fun" },
  T23: { name: "Tiny Awards 2023", url: TINY_AWARDS },
  T24: { name: "Tiny Awards 2024", url: TINY_AWARDS },
  T25: { name: "Tiny Awards 2025", url: TINY_AWARDS },
  T26: { name: "Tiny Awards 2026", url: TINY_AWARDS },
  U: { name: "The Useless Web", url: "https://theuselessweb.com/sites/" },
  H: { name: "The HTML Review", url: "https://thehtml.review/" },
  WC: { name: "Web Curios", url: "https://webcurios.co.uk/" },
  W: { name: "Whitney Artport", url: "https://whitney.org/artport" },
  O: { name: "Olia Lialina の作品一覧", url: "https://art.teleportacia.org/" },
  L: { name: "Jan Robert Leegte の作品一覧", url: "https://www.leegte.org/" },
  Z: { name: "Damon Zucconi の作品一覧", url: "https://www.damonzucconi.com/websites" },
  P: { name: "Pippin Barr の作品一覧", url: "https://pippinbarr.com/games/" },
  F: { name: "Lynn Fisher の作品一覧", url: "https://lynnandtonic.com/work/" },
  M: { name: "Studio Moniker の作品一覧", url: "https://studiomoniker.com/projects" },
};

/** The work the previous version showed on launch day. */
const FIRST_WORK_URL = "https://weavesilk.com";
/** Old enough that the initial collection never gets a "new" badge. */
const SEED_CREATED_AT = new Date("2026-12-01T00:00:00Z");

const seedWorksSchema = z.array(
  z.object({
    url: z.string(),
    title: z.string(),
    artist: z.string(),
    year: z.string(),
    kind: z.enum(workKind.enumValues),
    description: z.string(),
    source: z.string(),
    published: z.boolean(),
    note: z.string(),
  }),
);

/** Fills an empty database. Does nothing once any work exists, so admin edits are never undone. */
export async function seed(db: Db): Promise<{ inserted: number }> {
  const items = seedWorksSchema.parse(rawWorks);
  return db.transaction(async (tx) => {
    const [existing] = await tx.select({ id: works.id }).from(works).limit(1);
    if (existing) return { inserted: 0 };

    await tx.insert(sources).values(Object.values(SEED_SOURCES)).onConflictDoNothing();
    const saved = await tx.select({ id: sources.id, name: sources.name }).from(sources);
    const idByName = new Map(saved.map((s) => [s.name, s.id]));

    await tx.insert(works).values(
      items.map(({ source, ...item }) => ({
        ...item,
        sourceId: idByName.get(SEED_SOURCES[source]?.name ?? "") ?? null,
        createdAt: SEED_CREATED_AT,
      })),
    );
    const [first] = await tx.select({ id: works.id }).from(works).where(eq(works.url, FIRST_WORK_URL));
    if (first) await tx.insert(dailyPicks).values({ date: START_DATE, workId: first.id }).onConflictDoNothing();
    return { inserted: items.length };
  });
}
