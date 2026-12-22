import { afterEach, describe, expect, it, vi } from "vitest";
import { clientKey } from "@/lib/client-key";
import { addDays, dateRange, dayInJapan, formatLong, formatShort, isValidDay } from "@/lib/dates";
import { adminEnv, databaseEnv } from "@/lib/env";
import { formValues, invalid } from "@/lib/form-state";
import { createToken, hashClient, passwordMatches, SESSION_SECONDS, verifyToken } from "@/lib/session";
import { scheduleSchema, sourceSchema, workSchema } from "@/lib/validation";
import { breakable, cardArt, displayUrl, isNew } from "@/lib/work-view";

const secrets = { ADMIN_PASSWORD: "test-password-123", SESSION_SECRET: "x".repeat(32) };
const work = { url: "https://example.com", title: "A", artist: "", year: "", kind: "look", description: "", sourceId: "", note: "" };

afterEach(() => vi.unstubAllEnvs());

describe("dates", () => {
  it("switches days at midnight in Japan", () => {
    expect(dayInJapan(new Date("2026-12-22T14:59:59Z"))).toBe("2026-12-22");
    expect(dayInJapan(new Date("2026-12-22T15:00:00Z"))).toBe("2026-12-23");
  });
  it("validates and moves between days", () => {
    expect(["2026-12-22", "2026-02-30", "2026-1-1", "x"].map(isValidDay)).toEqual([true, false, false, false]);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(dateRange("2026-12-31", "2027-01-01")).toEqual(["2026-12-31", "2027-01-01"]);
    expect(dateRange("2027-01-02", "2027-01-01")).toEqual([]);
  });
  it("formats", () => {
    expect(formatLong("2026-12-22")).toBe("2026年12月22日（火）");
    expect(formatShort("2026-12-22")).toBe("12/22（火）");
  });
});

describe("session", () => {
  it("accepts its own token only until it expires", () => {
    const token = createToken(secrets, 0);
    expect(verifyToken(token, secrets, 1000)).toBe(true);
    expect(verifyToken(token, secrets, SESSION_SECONDS * 1000)).toBe(false);
  });
  it("rejects tampering and changed secrets", () => {
    const token = createToken(secrets);
    const signature = token.split(".")[1];
    for (const bad of [undefined, "", "1", `9999999999.${signature}`, `${token}x`, `${token}.x`]) {
      expect(verifyToken(bad, secrets)).toBe(false);
    }
    expect(verifyToken(token, { ...secrets, ADMIN_PASSWORD: "another-password" })).toBe(false);
  });
  it("checks passwords and hides addresses", () => {
    expect(passwordMatches("test-password-123", secrets)).toBe(true);
    expect(passwordMatches("", secrets)).toBe(false);
    expect(hashClient("127.0.0.1", secrets)).not.toContain("127");
  });
});

describe("client key", () => {
  it.each([
    ["203.0.113.5", "203.0.113.5"],
    ["::ffff:203.0.113.5", "203.0.113.5"],
    ["2001:db8:1:2:3:4:5:6", "2001:db8:1:2"],
    ["2001:0db8:1:2::9", "2001:db8:1:2"],
    ["2001:db8::1", "2001:db8:0:0"],
    ["unknown", "unknown"],
  ])("%s -> %s", (ip, key) => expect(clientKey(ip)).toBe(key));
});

describe("validation", () => {
  it("normalises a work", () => {
    expect(workSchema.parse({ ...work, title: " A ", sourceId: "3", published: "on" })).toMatchObject({ title: "A", sourceId: 3, published: true });
    expect(workSchema.parse(work)).toMatchObject({ sourceId: null, published: false });
  });
  it.each([{ url: "javascript:alert(1)" }, { url: "x" }, { title: " " }, { year: "20" }, { kind: "x" }, { sourceId: "x" }])("rejects %o", (bad) => {
    expect(workSchema.safeParse({ ...work, ...bad }).success).toBe(false);
  });
  it("checks sources and schedules", () => {
    expect(sourceSchema.safeParse({ name: "S", url: "" }).success).toBe(true);
    expect(sourceSchema.safeParse({ name: "S", url: "javascript:1" }).success).toBe(false);
    expect(scheduleSchema.safeParse({ date: "2027-01-01", workId: "1" }).success).toBe(true);
    expect(scheduleSchema.safeParse({ date: "2020-01-01", workId: "" }).success).toBe(false);
  });
  it("returns messages per field and keeps what was typed", () => {
    const form = new FormData();
    form.set("title", "");
    form.set("$ACTION_ID", "x");
    const values = formValues(form);
    expect(values).toEqual({ title: "" });
    const result = workSchema.safeParse({ ...work, ...values });
    expect(invalid(result.error!, values)).toMatchObject({ errors: { title: "作品名を入力してください" }, values });
  });
});

describe("env", () => {
  it("names the missing variable without leaking values", () => {
    vi.stubEnv("ADMIN_PASSWORD", "short");
    vi.stubEnv("SESSION_SECRET", "x".repeat(32));
    expect(adminEnv).toThrow(/ADMIN_PASSWORD/);
    expect(adminEnv).not.toThrow(/short"/);
    vi.stubEnv("DATABASE_URL", "postgres://x");
    expect(databaseEnv()).toEqual({ DATABASE_URL: "postgres://x" });
  });
});

describe("work view", () => {
  it("gives each work stable art", () => {
    const art = cardArt("https://a.example", "A");
    expect(cardArt("https://a.example", "A")).toEqual(art);
    expect(cardArt("https://b.example", "A").background).not.toBe(art.background);
    expect(art.shapes).toHaveLength(3);
  });
  it("formats text and the badge", () => {
    expect(displayUrl("https://a.example/")).toBe("a.example");
    expect(breakable("a.b")).toBe("a\u200B.b");
    const added = new Date("2026-12-22T00:00:00Z");
    expect([isNew(added, "2026-12-22"), isNew(added, "2027-01-05"), isNew(added, "2026-12-21")]).toEqual([true, false, false]);
  });
});
