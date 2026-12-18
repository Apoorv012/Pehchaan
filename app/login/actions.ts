"use server";

import { redirect } from "next/navigation";
import { endSession, startSession } from "@/lib/auth/session";
import { codeMatches, safeNext } from "@/lib/auth/token";
import { db } from "@/lib/db/mongo";
import { Account } from "@/lib/db/models";
import { normaliseIndianMobile } from "@/lib/profile/phone";

export type LoginState = { step: "phone" | "code"; phone?: string; error?: "phone" | "code" };

/** Two steps on one form: the mobile number, then the code. A new number gets an account on first login. */
export async function loginStep(_prev: LoginState, form: FormData): Promise<LoginState> {
  const phone = normaliseIndianMobile(String(form.get("phone") ?? ""));
  if (!phone) return { step: "phone", error: "phone" };
  if (form.get("step") === "phone") return { step: "code", phone };
  if (!codeMatches(String(form.get("code") ?? ""))) return { step: "code", phone, error: "code" };
  await db();
  const account = await Account.findOneAndUpdate({ phone }, { $set: { lastLoginAt: new Date() } }, { upsert: true, returnDocument: "after" }).lean();
  await startSession(String(account!._id));
  redirect(safeNext(String(form.get("next") ?? "")));
}

export async function logout() {
  await endSession();
  redirect("/");
}
