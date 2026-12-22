/** All days are calendar days in Japan, written as YYYY-MM-DD. */
export const TIME_ZONE = "Asia/Tokyo";
export const START_DATE = "2026-12-22";

const DAY_MS = 86_400_000;
const WEEKDAYS = "日月火水木金土";

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);

export function isValidDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = toDate(value);
  return !Number.isNaN(date.getTime()) && toDay(date) === value;
}

export function dayInJapan(date: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: TIME_ZONE }).format(date);
}

export const today = () => dayInJapan(new Date());

export const addDays = (day: string, n: number) => toDay(new Date(toDate(day).getTime() + n * DAY_MS));

export const daysBetween = (from: string, to: string) =>
  Math.round((toDate(to).getTime() - toDate(from).getTime()) / DAY_MS);

export const dateRange = (from: string, to: string) =>
  Array.from({ length: Math.max(0, daysBetween(from, to) + 1) }, (_, i) => addDays(from, i));

const parts = (day: string) => {
  const d = toDate(day);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), w: WEEKDAYS[d.getUTCDay()] };
};

export const formatLong = (day: string) => {
  const p = parts(day);
  return `${p.y}年${p.m}月${p.d}日（${p.w}）`;
};

export const formatShort = (day: string) => {
  const p = parts(day);
  return `${p.m}/${p.d}（${p.w}）`;
};
