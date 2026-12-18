import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { decodeSession, encodeSession, SESSION_DAYS } from "./token";

const COOKIE = "pehchaan_session";

export function sessionSecret(): string {
  const s = process.env.SESSION_SECRET ?? "";
  if (s.length < 32) throw new Error("SESSION_SECRET is missing or too short (32+ characters). See .env.example.");
  return s;
}

/** The logged-in account's id, or null. */
export async function currentAccountId(): Promise<string | null> {
  await connection(); // a login is per request: never part of a prerender
  return decodeSession((await cookies()).get(COOKIE)?.value, sessionSecret());
}

/** For pages: the account id, or off to the login page (coming back here afterwards). */
export async function requireAccount(next: string): Promise<string> {
  const id = await currentAccountId();
  if (!id) redirect(`/login?next=${encodeURIComponent(next)}`);
  return id;
}

export async function startSession(accountId: string) {
  (await cookies()).set(COOKIE, encodeSession(accountId, sessionSecret()), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}
