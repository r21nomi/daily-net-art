import { z } from "zod";
import { isValidDay, START_DATE } from "./dates";
import { KINDS } from "./kinds";

const text = (max: number) => z.string().trim().max(max, `${max}文字以内で入力してください`);
const httpUrl = z.url({ protocol: /^https?$/, error: "http:// か https:// で始まるURLを入力してください" }).max(2000);
const id = z.coerce.number<string>().int().positive().max(2_147_483_647);

export const idSchema = id;

export const workSchema = z.object({
  url: z.string().trim().pipe(httpUrl),
  title: text(200).min(1, "作品名を入力してください"),
  artist: text(200),
  year: text(4).regex(/^(\d{4})?$/, "西暦4桁で入力してください"),
  kind: z.enum(KINDS, { error: "種類を選んでください" }),
  description: text(1000),
  sourceId: z.union([z.literal("").transform(() => null), id], { error: "出典を選び直してください" }),
  published: z.literal("on").optional().transform((v) => v === "on"),
  note: text(1000),
});

export const sourceSchema = z.object({
  name: text(200).min(1, "名前を入力してください"),
  url: z.string().trim().pipe(z.union([z.literal(""), httpUrl], { error: "http:// か https:// で始まるURLを入力してください" })),
});

export const daySchema = z.string().refine((d) => isValidDay(d) && d >= START_DATE, "正しい日付を入力してください");
export const scheduleSchema = z.object({
  date: daySchema,
  workId: z.string().regex(/^\d+$/, "作品を選んでください").pipe(id),
});

export type WorkInput = z.infer<typeof workSchema>;
export type SourceInput = z.infer<typeof sourceSchema>;
