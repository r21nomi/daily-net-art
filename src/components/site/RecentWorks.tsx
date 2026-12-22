import Link from "next/link";
import type { DailyWork } from "@/db/picks";
import { formatShort } from "@/lib/dates";
import { KIND_LABELS } from "@/lib/kinds";
import { isNew } from "@/lib/work-view";

export function RecentWorks({ picks, current }: { picks: DailyWork[]; current: string | null }) {
  return (
    <section className="band">
      <div className="wrap">
        <h2>この2週間の作品</h2>
        <ul className="recent">
          {picks.map(({ date, work }) => (
            <li key={date}>
              <Link href={`/d/${date}`} prefetch={false} aria-current={date === current ? "date" : undefined}>
                <span>{formatShort(date)}{isNew(work.createdAt, date) && " · 新着"}</span>
                <b>{work.title}</b>
                <span>{KIND_LABELS[work.kind]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
