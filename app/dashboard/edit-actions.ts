"use server";

import { generateJson, withFallback } from "@/lib/ai/gemini";
import { assertCanEdit } from "@/lib/auth/owner";
import { db } from "@/lib/db/mongo";
import { Business, type BusinessDoc } from "@/lib/db/models";
import { applyImprovement, ImproveSchema, improvePrompt, type ImproveResult } from "@/lib/site/improve";
import { runChecks } from "@/lib/site/checks";
import { SiteDocSchema, type SiteDoc } from "@/lib/site/schema";
import { tokeniseDoc } from "@/lib/site/tokens";

async function load(id: string) {
  await assertCanEdit(id);
  await db();
  const biz = await Business.findById(id, { profile: 1, site: 1, slug: 1 }).lean<Pick<BusinessDoc, "profile" | "site" | "slug">>();
  if (!biz?.site) throw new Error("No published site");
  return biz;
}

/** The owner's wish, for the whole site or one section, applied to the editor's working copy (not saved). */
export async function improveSite(id: string, working: SiteDoc, wish: string, scopeId: string | null): Promise<ImproveResult | { error: "no-ai" | "empty" | "bad" }> {
  const biz = await load(id);
  const doc = SiteDocSchema.safeParse(working);
  if (!doc.success) return { error: "bad" };
  const text = wish.trim().slice(0, 600);
  if (!text) return { error: "empty" };
  const scope = scopeId ? (doc.data.sections.find((s) => s.id === scopeId) ?? null) : null;
  const { value, usedAi } = await withFallback(
    "improve",
    () => generateJson({ schema: ImproveSchema, prompt: improvePrompt(doc.data, biz.profile, text, scope), timeoutMs: 30_000 }),
    () => null,
  );
  if (!usedAi || !value) return { error: "no-ai" };
  return applyImprovement(doc.data, value, biz.profile, scope?.id ?? null);
}

/** "Publish changes": the editor's copy goes live after the same checks as a new site. */
export async function publishEdits(id: string, working: SiteDoc): Promise<{ ok: true } | { error: "bad" }> {
  const biz = await load(id);
  const parsed = SiteDocSchema.safeParse(working);
  if (!parsed.success) return { error: "bad" };
  const doc = runChecks(tokeniseDoc(parsed.data, biz.profile).doc, biz.profile).doc;
  await Business.updateOne({ _id: id }, { $set: { site: doc } });
  return { ok: true };
}

/** For the editor's "start again" button. */
export async function liveSite(id: string): Promise<SiteDoc> {
  return (await load(id)).site!;
}
