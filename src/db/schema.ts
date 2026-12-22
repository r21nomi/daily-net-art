import { boolean, date, index, integer, pgEnum, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const workKind = pgEnum("work_kind", ["look", "touch", "many"]);

export const sources = pgTable("sources", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  name: text("name").notNull().unique(),
  url: text("url").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const works = pgTable("works", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  url: text("url").notNull().unique(),
  title: text("title").notNull(),
  artist: text("artist").notNull().default(""),
  year: text("year").notNull().default(""),
  kind: workKind("kind").notNull(),
  description: text("description").notNull().default(""),
  sourceId: integer("source_id").references(() => sources.id, { onDelete: "set null" }),
  published: boolean("published").notNull().default(true),
  /** Admin-only memo, never shown on the public site. */
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Which work was (or will be) shown on each day. Stored so that history never shifts. */
export const dailyPicks = pgTable(
  "daily_picks",
  {
    date: date("date", { mode: "string" }).primaryKey(),
    /** Null once the work is deleted: the day stays taken instead of being given to another work. */
    workId: integer("work_id").references(() => works.id, { onDelete: "set null" }),
  },
  (t) => [index("daily_picks_work_id_idx").on(t.workId)],
);

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    clientHash: text("client_hash").notNull(),
    attemptedAt: timestamp("attempted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("login_attempts_client_idx").on(t.clientHash, t.attemptedAt)],
);

export type Source = typeof sources.$inferSelect;
export type Work = typeof works.$inferSelect;
