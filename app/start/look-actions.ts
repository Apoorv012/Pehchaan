"use server";

import { redirect } from "next/navigation";
import { backend } from "@/lib/backend/client";
import type { LookInput } from "@/server/services/onboarding";

export type { LookInput };

/** Build and save the style brief (on the backend), then move to Choose, which generates the 3 versions. */
export async function saveLook(id: string, input: LookInput): Promise<{ error: string } | void> {
  const r = await backend("saveLook", id, input);
  if ("redirect" in r) redirect(r.redirect);
  return r;
}
