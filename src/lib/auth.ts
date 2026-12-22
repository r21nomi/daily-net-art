import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminEnv } from "./env";
import { createToken, SESSION_SECONDS, verifyToken } from "./session";

const COOKIE = "admin_session";

export async function isAdmin(): Promise<boolean> {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? verifyToken(token, adminEnv()) : false;
}

/** Call first in every admin page and every admin server action. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}

export async function startSession(): Promise<void> {
  (await cookies()).set(COOKIE, createToken(adminEnv()), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
