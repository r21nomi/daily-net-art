import { cancelSchedule } from "@/app/admin/actions";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { ScheduleForm } from "@/components/admin/ScheduleForm";
import { getDb } from "@/db/client";
import { listScheduled } from "@/db/picks";
import { listPublishedWorks } from "@/db/works";
import { requireAdmin } from "@/lib/auth";
import { formatLong, today } from "@/lib/dates";

export default async function SchedulePage() {
  await requireAdmin();
  const day = today();
  const [scheduled, works] = await Promise.all([listScheduled(getDb(), day), listPublishedWorks(getDb())]);
  return (
    <>
      <h1>表示予定</h1>
      <p>指定がない日は、しばらく表示していない作品から自動で選ばれます。</p>
      <h2>日付を指定</h2>
      <ScheduleForm works={works.map(({ id, title }) => ({ id, title }))} today={day} />
      <h2>今日以降</h2>
      {scheduled.length === 0 && <p>決まっている日はありません。</p>}
      <ul className="rows">
        {scheduled.map((s) => (
          <li key={s.date}>
            <span className="main"><b>{s.title}</b><small>{formatLong(s.date)}</small></span>
            <DeleteButton
              action={cancelSchedule.bind(null, s.date)}
              label="取り消す"
              confirmation={`${formatLong(s.date)}の指定を取り消しますか？作品は自動で選び直されます。`}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
