"use server";

import { redirect } from "next/navigation";
import { backend } from "@/lib/backend/client";
import type { Picks } from "@/lib/site/assemble";

/** Make the 3 versions (once; the backend locks so a refresh or second tab waits for the first run). */
export async function makeVersions(id: string, opts: { again?: boolean } = {}): Promise<{ ok: boolean }> {
  return backend("makeVersions", id, opts);
}

/** Save every choice as the owner makes it, so a refresh or the co-pilot sees the same state. */
export async function savePicks(id: string, picks: Picks): Promise<{ ok: boolean }> {
  return backend("savePicks", id, picks);
}

/** "This looks good": assemble the chosen parts into one draft and go to the final check. */
export async function finaliseChoice(id: string, picks: Picks): Promise<{ error: string } | void> {
  const r = await backend("finaliseChoice", id, picks);
  if ("redirect" in r) redirect(r.redirect);
  return r;
}
