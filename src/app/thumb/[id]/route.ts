import type { NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { getThumbnail, getThumbnailInfo } from "@/db/thumbnails";
import { isAdmin } from "@/lib/auth";
import { today } from "@/lib/dates";
import { idSchema } from "@/lib/validation";
import { thumbnailUrl } from "@/lib/work-view";

/** The address carries the time of the last change, so browsers and the CDN may keep it for good. */
const PUBLIC = "public, max-age=31536000, s-maxage=31536000, immutable";
/** Images of works that visitors cannot see yet, and answers that depend on who asks. */
const PRIVATE = "private, no-store";
/** An image is only ever shown as an image, whatever its bytes are. */
const CONTENT_SECURITY_POLICY = "default-src 'none'; sandbox";

const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": PRIVATE } });

export async function GET(request: NextRequest, context: RouteContext<"/thumb/[id]">) {
  const id = idSchema.safeParse((await context.params).id);
  const info = id.success ? await getThumbnailInfo(getDb(), id.data, today()) : null;
  if (!id.success || !info) return notFound();
  // Like the work's own page: what is not public does not exist for visitors.
  if (!info.visible && !(await isAdmin())) return notFound();

  // Only the current address is served. Any other version is sent there, so made-up ones never load an image.
  const current = thumbnailUrl({ id: id.data, thumbnailAt: info.updatedAt });
  if (current && request.nextUrl.pathname + request.nextUrl.search !== current) {
    return new Response(null, { status: 307, headers: { Location: current, "Cache-Control": PRIVATE } });
  }

  const thumbnail = await getThumbnail(getDb(), id.data);
  if (!thumbnail) return notFound();
  return new Response(Buffer.from(thumbnail.data), {
    headers: {
      "Content-Type": thumbnail.contentType,
      "Cache-Control": info.visible ? PUBLIC : PRIVATE,
      "Content-Security-Policy": CONTENT_SECURITY_POLICY,
    },
  });
}
