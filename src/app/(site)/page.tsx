import { WorkPage } from "@/components/site/WorkPage";
import { getDb } from "@/db/client";
import { getDailyWork } from "@/db/picks";
import { today } from "@/lib/dates";

export default async function TodayPage() {
  const day = today();
  const pick = await getDailyWork(getDb(), day);
  return <WorkPage work={pick?.work ?? null} day={day} today={day} />;
}
