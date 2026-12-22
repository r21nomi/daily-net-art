import { getDb } from "@/db/client";
import { getRecentWorks } from "@/db/picks";
import { listPublishedWorks, type WorkWithSource } from "@/db/works";
import { Collection } from "./Collection";
import { Hero } from "./Hero";
import { RecentWorks } from "./RecentWorks";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

const RECENT_DAYS = 14;

/** `day` is null when a work is opened from the collection instead of a date. */
type Props = { work: WorkWithSource | null; day: string | null; today: string };

export async function WorkPage({ work, day, today }: Props) {
  const db = getDb();
  const [recent, all] = await Promise.all([getRecentWorks(db, today, RECENT_DAYS), listPublishedWorks(db)]);
  return (
    <>
      <SiteHeader day={day} today={today} workId={work?.id} />
      <main>
        {work ? <Hero work={work} day={day} today={today} /> : <p className="wrap message">この日の作品はありません。</p>}
        <RecentWorks picks={recent} current={day} />
        <Collection works={all.map(({ id, title, kind }) => ({ id, title, kind }))} />
      </main>
      <SiteFooter />
    </>
  );
}
