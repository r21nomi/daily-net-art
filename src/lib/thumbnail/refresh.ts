import type { ThumbnailOrigin } from "@/db/schema";
import { saveThumbnail, type SaveResult } from "@/db/thumbnails";
import type { Db } from "@/db/types";
import { getWork } from "@/db/works";
import { detectImageType } from "./image";

/** Takes a picture of a page. The real one drives a browser (`browser.ts`); tests pass a fake. */
export type Capture = (url: string) => Promise<Uint8Array>;

/**
 * Captures a work's page and stores it as the thumbnail. Throws when the capture
 * fails; the previous image then stays. With `replaceUpload: false` a work whose
 * image was uploaded by hand is skipped without opening the page. "kept" also
 * means the result was dropped because the work's URL changed during the capture.
 */
export async function captureThumbnail(
  db: Db,
  workId: number,
  capture: Capture,
  options: { replaceUpload: boolean },
): Promise<SaveResult> {
  const work = await getWork(db, workId);
  if (!work) return "missing";
  if (!options.replaceUpload && work.thumbnailOrigin === "upload") return "kept";
  const data = await capture(work.url);
  const contentType = detectImageType(data);
  if (!contentType) throw new Error(`The capture of ${work.url} is not an image`);
  // A capture takes a while. If the URL was edited meanwhile, this picture shows the wrong page.
  const current = await getWork(db, workId);
  if (!current) return "missing";
  if (current.url !== work.url) return "kept";
  return saveThumbnail(db, workId, { data, contentType, origin: "capture" }, options);
}

const LOG_LIMIT = 500;

/** For logs: the message only, cut short. A database error can carry a whole image in its details. */
export function describeError(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(0, LOG_LIMIT);
}

type Before = { url: string; thumbnailOrigin: ThumbnailOrigin | null } | null;

/** Whether a saved work now has a capture of a page it no longer points to. */
export function hasStaleCapture(before: Before, url: string): boolean {
  return before?.thumbnailOrigin === "capture" && before.url !== url;
}

/**
 * Whether saving a work should take a new capture: for a new work (`before` is null),
 * for one that has no image yet, and when the URL of a captured work changed.
 */
export function needsCapture(before: Before, url: string): boolean {
  return !before || before.thumbnailOrigin === null || hasStaleCapture(before, url);
}
