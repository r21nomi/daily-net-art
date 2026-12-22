import { and, count, eq, gt, lt } from "drizzle-orm";
import { loginAttempts } from "./schema";
import type { Db } from "./types";

export const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

/** Records an attempt *before* the password check, so parallel guesses all count. */
export async function registerAttempt(db: Db, clientHash: string, now = new Date()): Promise<boolean> {
  const since = new Date(now.getTime() - WINDOW_MS);
  await db.delete(loginAttempts).where(lt(loginAttempts.attemptedAt, since));
  await db.insert(loginAttempts).values({ clientHash, attemptedAt: now });
  const [row] = await db
    .select({ n: count() })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.clientHash, clientHash), gt(loginAttempts.attemptedAt, since)));
  return (row?.n ?? 0) <= MAX_ATTEMPTS;
}

export async function clearAttempts(db: Db, clientHash: string): Promise<void> {
  await db.delete(loginAttempts).where(eq(loginAttempts.clientHash, clientHash));
}
