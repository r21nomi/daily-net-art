import { z } from "zod";
import { sourceSchema, workSchema } from "./validation";

/** A person looks at every draft, so one run may only add as many as can be looked at. */
export const MAX_DRAFTS = 10;

/**
 * A work found by the weekly search. There is no `published` field on purpose, and unknown
 * keys are refused: a draft only goes public when the admin publishes it.
 */
export const draftSchema = z.strictObject({
  url: workSchema.shape.url,
  title: workSchema.shape.title,
  artist: workSchema.shape.artist.default(""),
  year: workSchema.shape.year.default(""),
  kind: workSchema.shape.kind,
  description: workSchema.shape.description.min(1, "説明文を入力してください"),
  source: z.strictObject({ name: sourceSchema.shape.name, url: sourceSchema.shape.url.default("") }),
  note: workSchema.shape.note.default(""),
});

export const draftsSchema = z.array(draftSchema).min(1).max(MAX_DRAFTS);

export type DraftInput = z.infer<typeof draftSchema>;
