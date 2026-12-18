import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Pure helpers for the login cookie and the login code (no Next.js imports, so they are easy to test).
 * Cookie value: "<accountId>.<expiresAtMs>.<hmac>".
 */

export const SESSION_DAYS = 30;

const mac = (secret: string, value: string) => createHmac("sha256", secret).update(value).digest("base64url");

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export function encodeSession(accountId: string, secret: string, now = Date.now()): string {
  const value = `${accountId}.${now + SESSION_DAYS * 86_400_000}`;
  return `${value}.${mac(secret, value)}`;
}

/** The account id, or null if the cookie is forged, malformed or expired. */
export function decodeSession(token: string | undefined, secret: string, now = Date.now()): string | null {
  const parts = token?.split(".") ?? [];
  if (parts.length !== 3) return null;
  const [id, exp, sig] = parts;
  if (!/^[a-f0-9]{24}$/.test(id) || !/^\d+$/.test(exp)) return null;
  if (!same(sig, mac(secret, `${id}.${exp}`))) return null;
  return Number(exp) > now ? id : null;
}

/**
 * Demo login: there is no SMS provider, so every number gets the same code (OTP_CODE, default 1234).
 * Swapping in real SMS (e.g. MSG91) means sending a random code here and checking a stored hash instead.
 */
export const loginCode = () => (process.env.OTP_CODE ?? "").trim() || "1234";
export const codeMatches = (entered: string) => same(entered.trim(), loginCode());

/** Only same-site paths are allowed after login ("/sites", not "//evil.com" or "https://…"). */
export function safeNext(next: string | null | undefined, fallback = "/sites"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
