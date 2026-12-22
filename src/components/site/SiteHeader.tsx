import Link from "next/link";
import { addDays, formatLong, START_DATE } from "@/lib/dates";
import { SITE_NAME } from "@/lib/site";
import { ArrowKeys } from "./ArrowKeys";

type Props = { day: string | null; today: string; workId?: number };

const dayPath = (day: string, today: string) => (day === today ? "/" : `/d/${day}`);

function DayLink({ href, children }: { href: string | null; children: string }) {
  if (!href) return <span className="pill" aria-disabled="true">{children}</span>;
  return <Link className="pill" href={href}>{children}</Link>;
}

export function SiteHeader({ day, today, workId }: Props) {
  const base = day ?? today;
  const previous = base > START_DATE ? dayPath(addDays(base, -1), today) : null;
  const next = base < today ? dayPath(addDays(base, 1), today) : null;
  return (
    <header className="site-header">
      <ArrowKeys previous={previous} next={next} />
      <div className="wrap">
        <div className="brand">
          <Link href="/">{SITE_NAME}</Link>
          <small>{formatLong(today)}</small>
        </div>
        <nav className="day-nav" aria-label="日付の移動">
          <DayLink href={previous}>← 前の日</DayLink>
          <DayLink href="/">今日</DayLink>
          <DayLink href={next}>次の日 →</DayLink>
          {/* A plain request each time: a prefetched or cached answer would not be random. */}
          <a className="pill" href={workId ? `/random?not=${workId}` : "/random"}>ランダム</a>
        </nav>
      </div>
    </header>
  );
}
