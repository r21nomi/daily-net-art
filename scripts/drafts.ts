import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { config } from "dotenv";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { addDrafts } from "../src/db/drafts";
import * as schema from "../src/db/schema";
import type { Db } from "../src/db/types";
import { listAllWorks } from "../src/db/works";
import { draftsSchema } from "../src/lib/drafts";
import { withCapture } from "../src/lib/thumbnail/browser";
import { captureThumbnail, describeError } from "../src/lib/thumbnail/refresh";

config({ path: [".env.local", ".env"], quiet: true });

const PREVIEW_DIR = path.join(".drafts", "previews");
const CONCURRENCY = 4;
const USAGE = `Usage:
  npm run drafts -- list                 registered works, as JSON lines
  npm run drafts -- preview URL [URL…]   screen captures into ${PREVIEW_DIR}, without touching the database
  npm run drafts -- add FILE.json        adds works as unpublished drafts, then takes their thumbnails`;

async function withDb<T>(run: (db: Db) => Promise<T>): Promise<T> {
  const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local first.");
  const pool = new Pool({ connectionString });
  try {
    return await run(drizzle(pool, { schema }));
  } finally {
    await pool.end();
  }
}

/** Runs a job for each item, a few at a time. A failed job is reported and does not stop the others. */
async function forEachPage<T>(items: T[], label: (item: T) => string, job: (item: T) => Promise<string>): Promise<void> {
  const queue = items.values();
  const worker = async () => {
    for (const item of queue) {
      try {
        console.info(`${await job(item)}  ${label(item)}`);
      } catch (error) {
        console.error(`failed  ${label(item)}: ${describeError(error).split("\n")[0]}`);
        process.exitCode = 1;
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
}

async function list(): Promise<void> {
  const works = await withDb(listAllWorks);
  for (const { id, url, title, artist, sourceName, published } of works) {
    console.info(JSON.stringify({ id, url, title, artist, source: sourceName, published }));
  }
}

async function preview(urls: string[]): Promise<void> {
  if (urls.length === 0) throw new Error(USAGE);
  await mkdir(PREVIEW_DIR, { recursive: true });
  const pages = urls.map((url, i) => ({ url, file: path.join(PREVIEW_DIR, `${String(i + 1).padStart(2, "0")}.jpg`) }));
  await withCapture((capture) =>
    forEachPage(pages, (p) => p.url, async ({ url, file }) => {
      await writeFile(file, await capture(url));
      return file;
    }),
  );
}

async function add(file: string | undefined): Promise<void> {
  if (!file) throw new Error(USAGE);
  const drafts = draftsSchema.parse(JSON.parse(await readFile(file, "utf8")));
  await withDb(async (db) => {
    const results = await addDrafts(db, drafts);
    for (const { status, id, title, url } of results) console.info(`${status}  ${id ?? "-"}  ${title} (${url})`);
    const added = results.flatMap(({ id, title }) => (id === null ? [] : [{ id, title }]));
    if (added.length === 0) return;
    await withCapture((capture) =>
      forEachPage(added, (w) => `thumbnail of ${w.title}`, ({ id }) => captureThumbnail(db, id, capture, { replaceUpload: false })),
    );
  });
}

const [command, ...args] = process.argv.slice(2);
if (command === "list") await list();
else if (command === "preview") await preview(args);
else if (command === "add") await add(args[0]);
else throw new Error(USAGE);
