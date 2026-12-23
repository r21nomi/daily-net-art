import { fitWithin, MAX_THUMBNAIL_BYTES, MAX_THUMBNAIL_EDGE } from "@/lib/thumbnail/image";

const JPEG_QUALITY = 0.85;

/**
 * Makes a chosen file small enough to upload: a file over the limit is scaled down
 * and re-encoded as JPEG in the browser. GIFs are left alone to keep their animation,
 * so a GIF that is too large is still too large afterwards.
 */
export async function shrinkImage(file: File): Promise<Blob> {
  if (file.size <= MAX_THUMBNAIL_BYTES || file.type === "image/gif") return file;
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = fitWithin(bitmap, MAX_THUMBNAIL_EDGE);
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot resize images");
    // JPEG has no transparency: without this, transparent areas would turn black.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    return await canvas.convertToBlob({ type: "image/jpeg", quality: JPEG_QUALITY });
  } finally {
    bitmap.close();
  }
}
