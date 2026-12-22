"use client";

import { useActionState } from "react";
import { saveSchedule } from "@/app/admin/actions";
import { Field } from "./Field";

export function ScheduleForm({ works, today }: { works: { id: number; title: string }[]; today: string }) {
  const [state, action, pending] = useActionState(saveSchedule, {});
  const v = state.values ?? { date: today, workId: "" };
  const e = state.errors ?? {};
  return (
    <form action={action}>
      <div className="inline-form">
        <Field name="date" label="日付" error={e.date}>{(c) => <input {...c} type="date" required min={today} defaultValue={v.date} />}</Field>
        <Field name="workId" label="作品" error={e.workId}>
          {(c) => (
            <select {...c} key={v.workId} required defaultValue={v.workId}>
              <option value="" disabled>選んでください</option>
              {works.map((w) => <option key={w.id} value={w.id}>{w.title}</option>)}
            </select>
          )}
        </Field>
        <button className="btn primary" type="submit" disabled={pending}>指定する</button>
      </div>
      <p className="form-message muted" role="status">{state.message}</p>
    </form>
  );
}
