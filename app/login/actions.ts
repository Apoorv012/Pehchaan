"use server";

import { redirect } from "next/navigation";
import { endSession, startSession } from "@/lib/auth/session";
import { safeNext } from "@/lib/auth/token";
import { backend } from "@/lib/backend/client";
import { normaliseIndianMobile } from "@/lib/profile/phone";

export type LoginState = { step: "phone" | "code"; phone?: string; error?: "phone" | "code" };

/**
 * Two steps on one form: the mobile number, then the code. The backend checks the code and finds or
 * creates the account; this app signs the session cookie with the account id it returns.
 */
export async function loginStep(_prev: LoginState, form: FormData): Promise<LoginState> {
  const phone = normaliseIndianMobile(String(form.get("phone") ?? ""));
  if (!phone) return { step: "phone", error: "phone" };
  if (form.get("step") === "phone") return { step: "code", phone };
  const r = await backend("login", phone, String(form.get("code") ?? ""));
  if ("error" in r) return r.error === "phone" ? { step: "phone", error: "phone" } : { step: "code", phone, error: "code" };
  await startSession(r.accountId);
  redirect(safeNext(String(form.get("next") ?? "")));
}

export async function logout() {
  await endSession();
  redirect("/");
}
