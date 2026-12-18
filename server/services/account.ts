import "server-only";
import { codeMatches } from "@/lib/auth/token";
import { db } from "@/lib/db/mongo";
import { Account } from "@/lib/db/models";
import { normaliseIndianMobile } from "@/lib/profile/phone";
import type { Ctx } from "../ctx";

/**
 * Check the login code and find or create the account for this number.
 * The Vercel app then signs the session cookie with the returned id.
 */
export async function login(_ctx: Ctx, rawPhone: string, code: string): Promise<{ accountId: string } | { error: "phone" | "code" }> {
  const phone = normaliseIndianMobile(String(rawPhone ?? ""));
  if (!phone) return { error: "phone" };
  if (!codeMatches(String(code ?? ""))) return { error: "code" };
  await db();
  const account = await Account.findOneAndUpdate({ phone }, { $set: { lastLoginAt: new Date() } }, { upsert: true, returnDocument: "after" }).lean();
  return { accountId: String(account!._id) };
}
