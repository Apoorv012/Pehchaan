"use server";

import { redirect } from "next/navigation";
import { backend } from "@/lib/backend/client";

/** The final check, once per draft (the backend locks so a refresh doesn't run it twice). */
export async function runReview(id: string): Promise<{ ok: boolean }> {
  return backend("runReview", id);
}

/** Put the checked draft live under a readable address, then show the owner their link. */
export async function publishSite(id: string): Promise<{ error: string } | void> {
  const r = await backend("publishSite", id);
  if ("redirect" in r) redirect(r.redirect);
  return r;
}
