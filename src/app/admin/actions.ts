"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { isUniqueViolation } from "@/db/errors";
import { cancelPick, schedulePick } from "@/db/picks";
import { createSource, deleteSource, updateSource } from "@/db/sources";
import { createWork, deleteWork, updateWork } from "@/db/works";
import { requireAdmin } from "@/lib/auth";
import { today } from "@/lib/dates";
import { formValues, invalid, type FormState } from "@/lib/form-state";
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

export async function saveWork(id: number | null, _: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const values = formValues(form);
  const input = workSchema.safeParse(values);
  if (!input.success) return invalid(input.error, values);

  const failure = await save("url", "このURLの作品は登録済みです", values, async () => {
    if (id === null) {
      await createWork(getDb(), input.data);
      return null;
    }
    const found = await updateWork(getDb(), idSchema.parse(id), input.data, today());
    return found ? null : { message: "この作品はすでに削除されています。", values };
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
