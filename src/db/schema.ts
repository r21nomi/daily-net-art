import { boolean, customType, date, index, integer, pgEnum, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { ImageType } from "../lib/thumbnail/image";

export const workKind = pgEnum("work_kind", ["look", "touch", "many"]);

export const thumbnailOrigin = pgEnum("thumbnail_origin", ["capture", "upload"]);

/** node-postgres returns a Buffer and PGlite a Uint8Array; both are read as a Uint8Array. */
const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({
  dataType: () => "bytea",
  toDriver: (value) => Buffer.from(value),
});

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

/**
 * The picture shown for a work: a screen capture, or an image the admin uploaded instead.
 * Kept out of `works` so that listing works never loads the image data.
 */
export const thumbnails = pgTable("thumbnails", {
  workId: integer("work_id").primaryKey().references(() => works.id, { onDelete: "cascade" }),
  data: bytea("data").notNull(),
  contentType: text("content_type").$type<ImageType>().notNull(),
  origin: thumbnailOrigin("origin").notNull(),
  /** Also the version in the image URL, so a new image is never served from a cache. */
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
export type ThumbnailOrigin = (typeof thumbnailOrigin.enumValues)[number];
