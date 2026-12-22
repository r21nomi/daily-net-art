import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { WorkPage } from "@/components/site/WorkPage";
import { getDb } from "@/db/client";
import { getWork } from "@/db/works";
import { today } from "@/lib/dates";
import { idSchema } from "@/lib/validation";

const load = cache(async (rawId: string) => {
  const id = idSchema.safeParse(rawId);
  const work = id.success ? await getWork(getDb(), id.data) : null;
  if (!work?.published) notFound();
  return work;
});

export async function generateMetadata({ params }: PageProps<"/w/[id]">): Promise<Metadata> {
  const work = await load((await params).id);
  return { title: work.title, description: work.description || undefined };
}

export default async function CollectionWorkPage({ params }: PageProps<"/w/[id]">) {
  const work = await load((await params).id);
  return <WorkPage work={work} day={null} today={today()} />;
}
