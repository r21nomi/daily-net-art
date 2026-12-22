import type { z } from "zod";

export type FormState = {
  message?: string;
  errors?: Record<string, string>;
  /** What was typed, so a rejected form is not emptied. */
  values?: Record<string, string>;
};

export function formValues(form: FormData): Record<string, string> {
  return Object.fromEntries(
    Array.from(form.entries()).filter((e): e is [string, string] => typeof e[1] === "string" && !e[0].startsWith("$")),
  );
}

export function invalid(error: z.ZodError, values: Record<string, string>): FormState {
  // Reversed so that the first problem of each field wins.
  const errors = Object.fromEntries(error.issues.toReversed().map((i) => [i.path.join("."), i.message]));
  return { message: "入力内容を確認してください。", errors, values };
}
