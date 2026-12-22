"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { Source, Work } from "@/db/schema";
import type { FormState } from "@/lib/form-state";
import { KIND_LABELS, KINDS } from "@/lib/kinds";
import { Field } from "./Field";

type Props = {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  sources: Pick<Source, "id" | "name">[];
  work?: Work;
};

const EMPTY = { url: "", title: "", artist: "", year: "", kind: "look", description: "", sourceId: "", published: "on", note: "" };

function initialValues(work?: Work): Record<string, string> {
  if (!work) return EMPTY;
  const { url, title, artist, year, kind, description, note } = work;
  return { url, title, artist, year, kind, description, note, sourceId: String(work.sourceId ?? ""), published: work.published ? "on" : "" };
}

export function WorkForm({ action, sources, work }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const v = state.values ?? initialValues(work);
  const e = state.errors ?? {};
  return (
    <form action={formAction} className="form">
      <Field name="url" label="URL" error={e.url}>{(c) => <input {...c} type="url" required defaultValue={v.url} placeholder="https://" />}</Field>
      <Field name="title" label="作品名" error={e.title}>{(c) => <input {...c} required maxLength={200} defaultValue={v.title} />}</Field>
      <div className="form-pair">
        <Field name="artist" label="作者" error={e.artist}>{(c) => <input {...c} maxLength={200} defaultValue={v.artist} />}</Field>
        <Field name="year" label="年" error={e.year}>{(c) => <input {...c} inputMode="numeric" maxLength={4} defaultValue={v.year} />}</Field>
      </div>
      <div className="form-pair">
        {/* Keyed: React resets a select after an action without re-reading defaultValue. */}
        <Field name="kind" label="種類" error={e.kind}>
          {(c) => (
            <select {...c} key={v.kind} defaultValue={v.kind}>
              {KINDS.map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
            </select>
          )}
        </Field>
        <Field name="sourceId" label="出典" error={e.sourceId}>
          {(c) => (
            <select {...c} key={v.sourceId} defaultValue={v.sourceId}>
              <option value="">なし</option>
              {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
        </Field>
      </div>
      <Field name="description" label="説明" error={e.description}>{(c) => <textarea {...c} rows={3} maxLength={1000} defaultValue={v.description} />}</Field>
      <Field name="note" label="メモ（サイトには表示されません）" error={e.note}>{(c) => <textarea {...c} rows={2} maxLength={1000} defaultValue={v.note} />}</Field>
      <label className="check"><input type="checkbox" name="published" key={v.published ?? ""} defaultChecked={v.published === "on"} />公開する</label>
      <p className="form-message field-error" role="alert">{state.message}</p>
      <div>
        <button className="btn primary" type="submit" disabled={pending}>保存</button>{" "}
        <Link className="btn" href="/admin">キャンセル</Link>
      </div>
    </form>
  );
}
