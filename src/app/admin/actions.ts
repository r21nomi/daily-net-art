"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getDb } from "@/db/client";
import { isUniqueViolation } from "@/db/errors";
import { cancelPick, schedulePick } from "@/db/picks";
import { createSource, deleteSource, updateSource } from "@/db/sources";
import { deleteCapture } from "@/db/thumbnails";
import { createWork, deleteWork, getWork, updateWork } from "@/db/works";
import { requireAdmin } from "@/lib/auth";
import { today } from "@/lib/dates";
import { formValues, invalid, type FormState } from "@/lib/form-state";
import { captureThumbnail, describeError, hasStaleCapture, needsCapture } from "@/lib/thumbnail/refresh";
import { daySchema, idSchema, scheduleSchema, sourceSchema, workSchema } from "@/lib/validation";

const refreshAll = () => revalidatePath("/", "layout");

/** Runs a save and turns a duplicate into a field error. Anything unexpected reaches the error page and the log. */
async function save(field: string, message: string, values: Record<string, string>, run: () => Promise<FormState | null>) {
  try {
    return await run();
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    return { message: "入力内容を確認してください。", errors: { [field]: message }, values };
  }
}

/**
 * Takes the screen capture after the response is sent, so that saving stays quick.
 * A failure is only logged: the work then has no image, and its edit page offers a retry.
 */
function captureLater(workId: number): void {
  after(async () => {
    try {
      // Loaded here, not at the top: if the browser cannot be loaded, saving works must still work.
      const { capturePage } = await import("@/lib/thumbnail/browser");
      await captureThumbnail(getDb(), workId, capturePage, { replaceUpload: false });
    } catch (error) {
      console.error(`Capture failed for work ${workId}: ${describeError(error)}`);
    }
  });
}

export async function saveWork(id: number | null, _: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const values = formValues(form);
  const input = workSchema.safeParse(values);
  if (!input.success) return invalid(input.error, values);

  const failure = await save("url", "このURLの作品は登録済みです", values, async () => {
    if (id === null) {
      captureLater(await createWork(getDb(), input.data));
      return null;
    }
    const workId = idSchema.parse(id);
    const before = await getWork(getDb(), workId);
    const found = await updateWork(getDb(), workId, input.data, today());
    if (!found) return { message: "この作品はすでに削除されています。", values };
    // The old capture shows another page now. Without it the work falls back to the drawn card until the new one is in.
    if (hasStaleCapture(before, input.data.url)) await deleteCapture(getDb(), workId);
    if (needsCapture(before, input.data.url)) captureLater(workId);
    return null;
  });
  if (failure) return failure;
  refreshAll();
  redirect("/admin");
}

export async function removeWork(id: number): Promise<void> {
  await requireAdmin();
  await deleteWork(getDb(), idSchema.parse(id), today());
  refreshAll();
  redirect("/admin");
}

export async function saveSource(id: number | null, _: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const values = formValues(form);
  const input = sourceSchema.safeParse(values);
  if (!input.success) return invalid(input.error, values);

  const failure = await save("name", "この名前の出典は登録済みです", values, async () => {
    if (id === null) {
      await createSource(getDb(), input.data);
      return null;
    }
    const found = await updateSource(getDb(), idSchema.parse(id), input.data);
    return found ? null : { message: "この出典はすでに削除されています。", values };
  });
  if (failure) return failure;
  refreshAll();
  return { message: "保存しました。" };
}

export async function removeSource(id: number): Promise<void> {
  await requireAdmin();
  await deleteSource(getDb(), idSchema.parse(id));
  refreshAll();
}

export async function saveSchedule(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const values = formValues(form);
  const input = scheduleSchema.safeParse(values);
  if (!input.success) return invalid(input.error, values);
  if (input.data.date < today()) {
    return { message: "入力内容を確認してください。", errors: { date: "今日以降の日付を選んでください" }, values };
  }
  if (!(await schedulePick(getDb(), input.data.date, input.data.workId))) {
    return { message: "この作品は公開されていません。", values };
  }
  refreshAll();
  return { message: "保存しました。" };
}

export async function cancelSchedule(date: string): Promise<void> {
  await requireAdmin();
  const day = daySchema.parse(date);
  const current = today();
  if (day < current) throw new Error("Past days cannot be changed");
  await cancelPick(getDb(), day, current);
  refreshAll();
}
