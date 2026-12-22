import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { getRandomWorkId } from "@/db/works";
import { idSchema } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const current = idSchema.safeParse(request.nextUrl.searchParams.get("not"));
  const id = await getRandomWorkId(getDb(), current.data);
  redirect(id ? `/w/${id}` : "/");
}
