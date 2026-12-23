import { and, asc, eq, isNull, ne, or, sql } from "drizzle-orm";
import type { ImageType } from "@/lib/thumbnail/image";
import { isForeignKeyViolation } from "./errors";
import { dailyPicks, thumbnails, works, type ThumbnailOrigin } from "./schema";
import type { Db } from "./types";

export type ThumbnailInput = { data: Uint8Array; contentType: ImageType; origin: ThumbnailOrigin };
export type SaveResult = "saved" | "kept" | "missing";

/**
 * When a work's image last changed, and whether visitors may see it: the work is
 * published, or it was shown on a day up to `today` (history keeps unpublished works).
 * The image of any other work is for the admin only.
 */
export async function getThumbnailInfo(db: Db, workId: number, today: string): Promise<{ updatedAt: Date; visible: boolean } | null> {
  const shown = sql`exists (select 1 from ${dailyPicks} where ${dailyPicks.workId} = ${works.id} and ${dailyPicks.date} <= ${today})`;
  const [row] = await db
    .select({ updatedAt: thumbnails.updatedAt, visible: sql<boolean>`${works.published} or ${shown}` })
    .from(thumbnails)
    .innerJoin(works, eq(works.id, thumbnails.workId))
    .where(eq(thumbnails.workId, workId));
  return row ?? null;
}

export async function getThumbnail(db: Db, workId: number): Promise<{ data: Uint8Array; contentType: ImageType } | null> {
  const [row] = await db
    .select({ data: thumbnails.data, contentType: thumbnails.contentType })
    .from(thumbnails)
    .where(eq(thumbnails.workId, workId));
  return row ?? null;
}

/**
 * Stores or replaces a work's image. With `replaceUpload: false` an image the admin
 * uploaded stays ("kept"), so an automatic capture never undoes a manual choice.
 * "missing" means the work was deleted in the meantime.
 */
export async function saveThumbnail(
  db: Db,
  workId: number,
  input: ThumbnailInput,
  { replaceUpload }: { replaceUpload: boolean } = { replaceUpload: true },
): Promise<SaveResult> {
  try {
    const saved = await db
      .insert(thumbnails)
      .values({ workId, ...input })
      .onConflictDoUpdate({
        target: thumbnails.workId,
        set: { ...input, updatedAt: new Date() },
        setWhere: replaceUpload ? undefined : ne(thumbnails.origin, "upload"),
      })
      .returning({ workId: thumbnails.workId });
    return saved.length > 0 ? "saved" : "kept";
  } catch (error) {
    if (!isForeignKeyViolation(error)) throw error;
    return "missing";
  }
}

/** Removes an automatic capture, for when it no longer shows the work's page. An uploaded image stays. */
export async function deleteCapture(db: Db, workId: number): Promise<void> {
  await db.delete(thumbnails).where(and(eq(thumbnails.workId, workId), eq(thumbnails.origin, "capture")));
}

/** Works without an image; with `retake`, also those whose image is an automatic capture. Uploads are never listed. */
export function listCaptureTargets(db: Db, { retake }: { retake: boolean }): Promise<{ id: number; url: string; title: string }[]> {
  const withoutImage = isNull(thumbnails.workId);
  return db
    .select({ id: works.id, url: works.url, title: works.title })
    .from(works)
    .leftJoin(thumbnails, eq(thumbnails.workId, works.id))
    .where(retake ? or(withoutImage, eq(thumbnails.origin, "capture")) : withoutImage)
    .orderBy(asc(works.id));
}
