"use server";

import { assertCanEdit } from "@/lib/auth/owner";
import { requireAccount } from "@/lib/auth/session";
import { Types } from "mongoose";
import { redirect } from "next/navigation";
import { db } from "@/lib/db/mongo";
import { Business } from "@/lib/db/models";
import { getOnboarding } from "@/lib/data/onboarding";
import { parseBasics, type BasicsField } from "@/lib/onboarding/basics";
import { advance, stepPath } from "@/lib/onboarding/steps";
import { emptyProfile } from "@/lib/profile/schema";

/** "Start": create a draft business for the logged-in owner, in the chosen language, and go to Basics. */
export async function startOnboarding(formData: FormData) {
  const owner = await requireAccount("/start");
  const lang = formData.get("lang") === "hi" ? "hi" : "en";
  await db();
  const _id = new Types.ObjectId();
  await Business.create({ _id, owner, slug: `draft-${_id}`, status: "basics", profile: emptyProfile(lang) });
  redirect(stepPath(String(_id), "basics"));
}

export type BasicsState = { errors?: Partial<Record<BasicsField, true>>; values?: Record<string, string> };

/** Save the typed facts. Returns field errors, or redirects to the next step. */
export async function saveBasics(id: string, _prev: BasicsState, formData: FormData): Promise<BasicsState> {
  await assertCanEdit(id);
  const values = Object.fromEntries([...formData.entries()].filter(([k]) => !k.startsWith("$")).map(([k, v]) => [k, String(v)]));
  const result = parseBasics(values);
  if (!result.ok) return { errors: result.errors, values };

  const biz = await getOnboarding(id);
  if (!biz) return { errors: {}, values };
  const set: Record<string, unknown> = { status: advance(biz.status, "basics") };
  for (const [k, v] of Object.entries(result.patch)) set[`profile.${k}`] = v;
  const unset: Record<string, ""> = {};
  for (const k of ["ownerName", "category", "whatsapp", "landmark"] as const) if (result.patch[k] === undefined) unset[`profile.${k}`] = "";
  await Business.updateOne({ _id: id }, { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) });
  redirect(stepPath(id, "talk"));
}
