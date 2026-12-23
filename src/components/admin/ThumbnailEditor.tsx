"use client";

import Image from "next/image";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type { ThumbnailOrigin } from "@/db/schema";
import type { FormState } from "@/lib/form-state";
import { IMAGE_TYPES, MAX_THUMBNAIL_BYTES } from "@/lib/thumbnail/image";
import { shrinkImage } from "./shrink-image";

type Props = {
  src: string | null;
  origin: ThumbnailOrigin | null;
  retake: () => Promise<FormState>;
  upload: (state: FormState, form: FormData) => Promise<FormState>;
};

const UPLOAD_FIELD = "image";
const STATUS: Record<ThumbnailOrigin | "none", string> = {
  capture: "サイトの画面キャプチャーを表示しています。",
  upload: "アップロードした画像を表示しています。",
  none: "まだ画像がありません。保存した直後は、キャプチャーを撮っている途中のことがあります。少し待って再読み込みしてください。",
};

/** Shrinks the chosen file in the browser first, so that a large screenshot fits in one request. */
async function prepareUpload(file: FormDataEntryValue | null): Promise<FormData | string> {
  if (!(file instanceof File) || file.size === 0) return "画像を選んでください。";
  try {
    const image = await shrinkImage(file);
    if (image.size > MAX_THUMBNAIL_BYTES) return "画像が大きすぎます。2MB以下にしてください。";
    const prepared = new FormData();
    prepared.set(UPLOAD_FIELD, image, file.name);
    return prepared;
  } catch (error) {
    console.error("Could not read the chosen image", error);
    return "この画像は読み込めませんでした。PNG・JPEG・WebP・GIF の画像を選んでください。";
  }
}

/** Shows its own form's progress, and is disabled while either form is busy. */
function Submit({ className, disabled, label, busyLabel }: { className: string; disabled: boolean; label: string; busyLabel: string }) {
  const { pending } = useFormStatus();
  return <button className={className} type="submit" disabled={disabled}>{pending ? busyLabel : label}</button>;
}

export function ThumbnailEditor({ src, origin, retake, upload }: Props) {
  // One state for both forms, so that only the result of the last change is shown.
  const [state, action, pending] = useActionState(async (previous: FormState, form: FormData): Promise<FormState> => {
    if (!form.has(UPLOAD_FIELD)) return retake();
    const prepared = await prepareUpload(form.get(UPLOAD_FIELD));
    return typeof prepared === "string" ? { message: prepared } : upload(previous, prepared);
  }, {});
  return (
    <div className="thumb-editor">
      <div className="thumb-frame">
        {src
          ? <Image src={src} alt="現在のサムネイル" width={1280} height={800} unoptimized />
          : <span className="muted">画像なし</span>}
      </div>
      <div className="thumb-controls">
        <p className="form-message">{STATUS[origin ?? "none"]}</p>
        <p className="form-message" role="status">{state.message}</p>
        <form action={action}>
          <Submit className="btn" disabled={pending} label="キャプチャーを撮り直す" busyLabel="撮影中…" />
          <p className="form-message muted">30秒ほどかかることがあります。アップロードした画像は置き換わります。</p>
        </form>
        <form action={action}>
          <label>
            任意の画像に変更（PNG・JPEG・WebP・GIF）
            <input type="file" name={UPLOAD_FIELD} accept={IMAGE_TYPES.join(",")} required />
          </label>
          <Submit className="btn primary" disabled={pending} label="この画像にする" busyLabel="アップロード中…" />
        </form>
      </div>
    </div>
  );
}
