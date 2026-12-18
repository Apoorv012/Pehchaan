"use server";

import { backend } from "@/lib/backend/client";
import type { ImproveResult } from "@/lib/site/improve";
import type { SiteDoc } from "@/lib/site/schema";

/** The owner's wish, for the whole site or one section, applied to the editor's working copy (not saved). */
export async function improveSite(id: string, working: SiteDoc, wish: string, scopeId: string | null): Promise<ImproveResult | { error: "no-ai" | "empty" | "bad" }> {
  return backend("improveSite", id, working, wish, scopeId);
}

/** "Publish changes": the editor's copy goes live after the same checks as a new site. */
export async function publishEdits(id: string, working: SiteDoc): Promise<{ ok: true } | { error: "bad" }> {
  return backend("publishEdits", id, working);
}

/** For the editor's "start again" button. */
export async function liveSite(id: string): Promise<SiteDoc> {
  return backend("liveSite", id);
}
