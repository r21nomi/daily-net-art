"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { clearAttempts, registerAttempt } from "@/db/login-attempts";
import { endSession, startSession } from "@/lib/auth";
import { clientKey } from "@/lib/client-key";
import { adminEnv } from "@/lib/env";
import type { FormState } from "@/lib/form-state";
import { hashClient, passwordMatches } from "@/lib/session";

/** Vercel overwrites this header, so visitors cannot forge it there. */
async function clientIp(): Promise<string> {
  return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const env = adminEnv();
  const db = getDb();
  const client = hashClient(clientKey(await clientIp()), env);
  if (!(await registerAttempt(db, client))) {
    return { message: "試行回数が多すぎます。15分ほど待ってからお試しください。" };
  }
  const password = form.get("password");
  if (typeof password !== "string" || !passwordMatches(password, env)) {
    return { message: "パスワードが違います。" };
  }
  await clearAttempts(db, client);
  await startSession();
  redirect("/admin");
}

export async function logout(): Promise<void> {
  await endSession();
  redirect("/admin/login");
}
