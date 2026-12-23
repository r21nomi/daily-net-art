export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

/** Must stay under `serverActions.bodySizeLimit` in next.config.ts. */
export const MAX_THUMBNAIL_BYTES = 2 * 1024 * 1024;
/** Larger uploads are scaled down in the browser to fit a square of this size. */
export const MAX_THUMBNAIL_EDGE = 1600;

const SIGNATURES: { type: ImageType; offset: number; bytes: number[] }[] = [
  { type: "image/jpeg", offset: 0, bytes: [0xff, 0xd8, 0xff] },
  { type: "image/png", offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { type: "image/gif", offset: 0, bytes: [0x47, 0x49, 0x46, 0x38] },
  // RIFF....WEBP
  { type: "image/webp", offset: 8, bytes: [0x57, 0x45, 0x42, 0x50] },
];
const RIFF = [0x52, 0x49, 0x46, 0x46];

const startsWith = (data: Uint8Array, bytes: number[], offset = 0) => bytes.every((byte, i) => data[offset + i] === byte);

/** Reads the file signature. The name and the declared type are never trusted, and SVG is never accepted. */
export function detectImageType(data: Uint8Array): ImageType | null {
  const match = SIGNATURES.find(({ bytes, offset }) => startsWith(data, bytes, offset));
  if (!match) return null;
  if (match.type === "image/webp" && !startsWith(data, RIFF)) return null;
  return match.type;
}

export type Size = { width: number; height: number };

/** The largest size with the same proportions that fits a square of `edge`. Never enlarges. */
export function fitWithin({ width, height }: Size, edge: number): Size {
  const scale = Math.min(1, edge / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export type UploadResult = { ok: true; data: Uint8Array; contentType: ImageType } | { ok: false; message: string };

export async function readThumbnailUpload(value: FormDataEntryValue | null): Promise<UploadResult> {
  if (!(value instanceof File) || value.size === 0) return { ok: false, message: "画像を選んでください。" };
  if (value.size > MAX_THUMBNAIL_BYTES) return { ok: false, message: "画像が大きすぎます。2MB以下にしてください。" };
  const data = new Uint8Array(await value.arrayBuffer());
  const contentType = detectImageType(data);
  if (!contentType) return { ok: false, message: "PNG・JPEG・WebP・GIF の画像を選んでください。" };
  return { ok: true, data, contentType };
}
