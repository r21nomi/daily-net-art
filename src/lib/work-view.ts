import { dayInJapan, daysBetween } from "./dates";

const NEW_BADGE_DAYS = 14;

/** FNV-1a. Gives every work its own stable colours. */
export function hash(value: string): number {
  return Array.from(value).reduce((h, c) => Math.imul(h ^ (c.codePointAt(0) ?? 0), 16777619), 2166136261) >>> 0;
}

export type Shape = { left: string; top: string; width: string; borderRadius: string; background: string };

export function cardArt(url: string, title: string): { background: string; shapes: Shape[] } {
  const hue = hash(url) % 360;
  const seed = hash(title);
  const specs = [
    { x: 8, y: 62, size: 26, radius: "50%", color: `${(hue + 150) % 360} 85% 58%` },
    { x: 70, y: 10, size: 20, radius: "0", color: `${(hue + 60) % 360} 85% 58%` },
    { x: 74, y: 64, size: 14, radius: "50%", color: "0 0% 100%" },
  ];
  return {
    background: `hsl(${hue} 90% 64%)`,
    shapes: specs.map(({ x, y, size, radius, color }, i) => ({
      left: `${x + ((seed >>> (i * 3)) % 12) - 6}%`,
      top: `${y}%`,
      width: `${size}%`,
      borderRadius: radius,
      background: `hsl(${color})`,
    })),
  };
}

/** Null while the work has no image; the caller then draws `cardArt` instead. */
export function thumbnailUrl({ id, thumbnailAt }: { id: number; thumbnailAt: Date | null }): string | null {
  return thumbnailAt ? `/thumb/${id}?v=${thumbnailAt.getTime()}` : null;
}

export const displayUrl = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");

/** Lets long domain names wrap at the dots. */
export const breakable = (title: string) => title.replaceAll(".", "\u200B.");

export function isNew(createdAt: Date, day: string): boolean {
  const age = daysBetween(dayInJapan(createdAt), day);
  return age >= 0 && age < NEW_BADGE_DAYS;
}
