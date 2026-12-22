import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { WorkPage } from "@/components/site/WorkPage";
import { getDb } from "@/db/client";
import { getDailyWork } from "@/db/picks";
import { formatLong, isValidDay, START_DATE, today } from "@/lib/dates";

// Validates before touching the database: future days must not be assigned early.
const load = cache(async (date: string) => {
  if (!isValidDay(date) || date < START_DATE || date > today()) notFound();
  return getDailyWork(getDb(), date);
});

export async function generateMetadata({ params }: PageProps<"/d/[date]">): Promise<Metadata> {
  const { date } = await params;
  const pick = await load(date);
  return { title: pick ? `${pick.work.title}（${formatLong(date)}）` : formatLong(date) };
}

export default async function DayPage({ params }: PageProps<"/d/[date]">) {
  const { date } = await params;
  const current = today();
  if (date === current) redirect("/");
  const pick = await load(date);
  return <WorkPage work={pick?.work ?? null} day={date} today={current} />;
}
