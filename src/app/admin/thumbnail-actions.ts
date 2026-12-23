"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { saveThumbnail } from "@/db/thumbnails";
import { requireAdmin } from "@/lib/auth";
import type { FormState } from "@/lib/form-state";
import { readThumbnailUpload } from "@/lib/thumbnail/image";
import { captureThumbnail, describeError } from "@/lib/thumbnail/refresh";
import { idSchema } from "@/lib/validation";

const DELETED = { message: "この作品はすでに削除されています。" };
const refreshAll = () => revalidatePath("/", "layout");

/** Takes a new capture on request. Replaces an uploaded image too: the admin asked for it. */
export async function retakeThumbnail(id: number): Promise<FormState> {
  await requireAdmin();
  const workId = idSchema.parse(id);
  try {
    // Loaded here, not at the top: if the browser cannot be loaded, the rest of the page must still work.
    const { capturePage } = await import("@/lib/thumbnail/browser");
    const result = await captureThumbnail(getDb(), workId, capturePage, { replaceUpload: true });
    if (result === "missing") return DELETED;
    if (result === "kept") return { message: "撮影中にURLが変更されました。もう一度撮り直してください。" };
  } catch (error) {
    console.error(`Capture failed for work ${workId}: ${describeError(error)}`);
    return { message: "キャプチャーを撮れませんでした。サイトが開けるか確認するか、画像をアップロードしてください。" };
  }
  refreshAll();
  return { message: "キャプチャーを撮り直しました。" };
}

export async function uploadThumbnail(id: number, _: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const workId = idSchema.parse(id);
  const upload = await readThumbnailUpload(form.get("image"));
  if (!upload.ok) return { message: upload.message };
  const { data, contentType } = upload;
  const result = await saveThumbnail(getDb(), workId, { data, contentType, origin: "upload" });
  if (result === "missing") return DELETED;
  refreshAll();
  return { message: "画像を変更しました。" };
}
