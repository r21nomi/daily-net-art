"use client";

import { useActionState } from "react";
import type { Source } from "@/db/schema";
import type { FormState } from "@/lib/form-state";
import { Field } from "./Field";

type Props = {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submitLabel: string;
  source?: Source;
};

export function SourceForm({ action, submitLabel, source }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const v = state.values ?? { name: source?.name ?? "", url: source?.url ?? "" };
  const e = state.errors ?? {};
  const idPrefix = `source-${source?.id ?? "new"}-`;
  return (
    <form action={formAction}>
      <div className="inline-form">
        <Field name="name" label="名前" error={e.name} idPrefix={idPrefix}>{(c) => <input {...c} required maxLength={200} defaultValue={v.name} />}</Field>
        <Field name="url" label="URL" error={e.url} idPrefix={idPrefix}>{(c) => <input {...c} type="url" defaultValue={v.url} />}</Field>
        <button className="btn" type="submit" disabled={pending}>{submitLabel}</button>
      </div>
      <p className="form-message muted" role="status">{state.message}</p>
    </form>
  );
}
