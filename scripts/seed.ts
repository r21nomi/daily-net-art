import { config } from "dotenv";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../src/db/schema";
import { seed } from "../src/db/seed";

config({ path: [".env.local", ".env"], quiet: true });

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local first.");

const pool = new Pool({ connectionString });
try {
  const { inserted } = await seed(drizzle(pool, { schema }));
  console.log(inserted > 0 ? `Inserted ${inserted} works.` : "Works already exist; nothing to do.");
} finally {
  await pool.end();
}
