import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_SECONDS = 60 * 60 * 24 * 7;

type Secrets = { ADMIN_PASSWORD: string; SESSION_SECRET: string };

const hmac = (key: string, value: string) => createHmac("sha256", key).update(value).digest();

// The password is part of the signature, so changing it ends every session.
const sign = (expires: string, s: Secrets) =>
  hmac(s.SESSION_SECRET, `session:${expires}:${s.ADMIN_PASSWORD}`).toString("base64url");

export function passwordMatches(input: string, s: Secrets): boolean {
  return timingSafeEqual(hmac(s.SESSION_SECRET, input), hmac(s.SESSION_SECRET, s.ADMIN_PASSWORD));
}

export function createToken(s: Secrets, now = Date.now()): string {
  const expires = String(Math.floor(now / 1000) + SESSION_SECONDS);
  return `${expires}.${sign(expires, s)}`;
}

export function verifyToken(token: string | undefined, s: Secrets, now = Date.now()): boolean {
  const [expires, signature, ...rest] = (token ?? "").split(".");
  if (!expires || !signature || rest.length > 0 || !/^\d+$/.test(expires)) return false;
  const given = Buffer.from(signature);
  const expected = Buffer.from(sign(expires, s));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false;
  return Number(expires) * 1000 > now;
}

export const hashClient = (ip: string, s: Secrets) => hmac(s.SESSION_SECRET, `client:${ip}`).toString("hex");
