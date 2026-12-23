import { eq } from "drizzle-orm";
import type { DraftInput } from "../lib/drafts";
import { sources, works } from "./schema";
import type { Db } from "./types";

/** The same limit the seed data keeps, so that no artist takes over the collection. */
export const MAX_WORKS_PER_ARTIST = 4;

export type DraftStatus = "added" | "duplicate" | "artist-limit";
export type DraftResult = { url: string; title: string; status: DraftStatus; id: number | null };

/** Equal for addresses that open the same page: the scheme, `www.` and a trailing slash do not count. */
export function urlKey(url: string): string {
  const { host, pathname, search, hash } = new URL(url);
  return `${host.replace(/^www\./, "")}${pathname.replace(/\/+$/, "")}${search}${hash}`;
}

const artistKey = (artist: string) => artist.trim().toLowerCase();

async function findOrCreateSource(db: Db, { name, url }: DraftInput["source"]): Promise<number> {
  const [created] = await db.insert(sources).values({ name, url }).onConflictDoNothing().returning({ id: sources.id });
  if (created) return created.id;
  const [existing] = await db.select({ id: sources.id }).from(sources).where(eq(sources.name, name));
  if (!existing) throw new Error(`The source "${name}" could not be saved`);
  return existing.id;
}

async function addDraft(db: Db, draft: DraftInput): Promise<DraftResult> {
  const { source, ...values } = draft;
  const result = (status: DraftStatus, id: number | null = null) => ({ url: draft.url, title: draft.title, status, id });
  const existing = await db.select({ url: works.url, artist: works.artist }).from(works);
  if (existing.some((w) => urlKey(w.url) === urlKey(draft.url))) return result("duplicate");
  const artist = artistKey(draft.artist);
  const sameArtist = artist ? existing.filter((w) => artistKey(w.artist) === artist).length : 0;
  if (sameArtist >= MAX_WORKS_PER_ARTIST) return result("artist-limit");

  const sourceId = await findOrCreateSource(db, source);
  const [row] = await db.insert(works).values({ ...values, sourceId, published: false }).returning({ id: works.id });
  if (!row) throw new Error("Insert returned no row");
  return result("added", row.id);
}

/** Adds unpublished works, all or none. Works that are registered already, or over the artist limit, are skipped. */
export function addDrafts(db: Db, drafts: DraftInput[]): Promise<DraftResult[]> {
  return db.transaction(async (tx) => {
    const results: DraftResult[] = [];
    // One at a time: each check has to see the drafts added before it.
    for (const draft of drafts) results.push(await addDraft(tx, draft));
    return results;
  });
}
