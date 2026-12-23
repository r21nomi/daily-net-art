import { config } from "dotenv";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../src/db/schema";
import { listCaptureTargets } from "../src/db/thumbnails";
import type { Db } from "../src/db/types";
import { withCapture } from "../src/lib/thumbnail/browser";
import { captureThumbnail, describeError, type Capture } from "../src/lib/thumbnail/refresh";

config({ path: [".env.local", ".env"], quiet: true });

/** Pages open side by side; more than a few makes animated works stutter in their capture. */
const CONCURRENCY = 4;
const RETAKE_FLAG = "--retake";

type Target = { id: number; url: string; title: string };
type Outcome = { target: Target; error: unknown };

async function captureOne(db: Db, capture: Capture, target: Target): Promise<Outcome | null> {
  try {
    const result = await captureThumbnail(db, target.id, capture, { replaceUpload: false });
    console.info(`${result.padEnd(7)} ${target.title} (${target.url})`);
    return null;
  } catch (error) {
    console.error(`failed  ${target.title} (${target.url}): ${describeError(error).split("\n")[0]}`);
    return { target, error };
  }
}

/** Works through the list with a fixed number of pages open at a time. */
async function captureAll(db: Db, capture: Capture, targets: Target[]): Promise<Outcome[]> {
  const queue = targets.values();
  const worker = async (): Promise<Outcome[]> => {
    const failures: Outcome[] = [];
    for (const target of queue) {
      const failure = await captureOne(db, capture, target);
      if (failure) failures.push(failure);
    }
    return failures;
  };
  return (await Promise.all(Array.from({ length: CONCURRENCY }, worker))).flat();
}

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local first.");

const pool = new Pool({ connectionString });
try {
  const db = drizzle(pool, { schema });
  const targets = await listCaptureTargets(db, { retake: process.argv.includes(RETAKE_FLAG) });
  if (targets.length === 0) {
    console.info(`Every work has a thumbnail. Pass ${RETAKE_FLAG} to take the automatic captures again.`);
  } else {
    const failures = await withCapture((capture) => captureAll(db, capture, targets));
    console.info(`Captured ${targets.length - failures.length} of ${targets.length} works.`);
    if (failures.length > 0) {
      console.info(`Not captured: ${failures.map((f) => f.target.title).join(", ")}`);
      process.exitCode = 1;
    }
  }
} finally {
  await pool.end();
}
