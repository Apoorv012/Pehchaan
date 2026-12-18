"use server";

import { redirect } from "next/navigation";
import { requireAccount } from "@/lib/auth/session";
import { backend } from "@/lib/backend/client";
import type { BasicsState } from "@/server/services/onboarding";

export type { BasicsState };

/** "Start": create a draft business for the logged-in owner, in the chosen language, and go to Basics. */
export async function startOnboarding(formData: FormData) {
  await requireAccount("/start");
  const r = await backend("startOnboarding", formData.get("lang") === "hi" ? "hi" : "en");
  redirect(r.redirect);
}

/** Save the typed facts. Returns field errors, or redirects to the next step. */
export async function saveBasics(id: string, _prev: BasicsState, formData: FormData): Promise<BasicsState> {
  const values = Object.fromEntries([...formData.entries()].filter(([k]) => !k.startsWith("$")).map(([k, v]) => [k, String(v)]));
  const r = await backend("saveBasics", id, values);
  if ("redirect" in r) redirect(r.redirect);
  return r;
}
