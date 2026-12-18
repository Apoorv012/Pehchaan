"use server";

import { assertCanEdit } from "@/lib/auth/owner";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Business, type VersionMeta } from "@/lib/db/models";
import { getOnboarding } from "@/lib/data/onboarding";
import { advance, stepPath } from "@/lib/onboarding/steps";
import { assemble, PicksSchema, type Picks } from "@/lib/site/assemble";
import { generateVersions } from "@/lib/site/generate";
import { tokeniseDoc } from "@/lib/site/tokens";
import { moveDescriptionsToNotes } from "@/lib/site/notes";
import type { StyleBrief } from "@/lib/style/brief";

const LOCK_MS = 120_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Make the 3 versions (once). A lock on the business stops a refresh or a second tab from
 * starting a second generation; they wait for the first one instead.
 */
export async function makeVersions(id: string, opts: { again?: boolean } = {}): Promise<{ ok: boolean }> {
  await assertCanEdit(id);
  const biz = await getOnboarding(id);
  if (!biz) return { ok: false };
  if (biz.versions.length === 3 && !opts.again) return { ok: true };

  const now = new Date();
  const claimed = await Business.findOneAndUpdate(
    { _id: id, $or: [{ generatingAt: { $exists: false } }, { generatingAt: null }, { generatingAt: { $lt: new Date(now.getTime() - LOCK_MS) } }] },
    { $set: { generatingAt: now } },
  );
  if (!claimed) {
    // Someone else is generating: wait for it.
    for (let waited = 0; waited < LOCK_MS; waited += 1500) {
      await sleep(1500);
      const b = await getOnboarding(id);
      if (b && !b.generatingAt && b.versions.length === 3) return { ok: true };
    }
    return { ok: false };
  }

  try {
    const generated = await generateVersions(biz.profile, biz.styleBrief as StyleBrief | undefined, `${id}${opts.again ? now.getTime() : ""}`);
    const meta: VersionMeta[] = generated.map((g) => ({ label: g.label, kind: g.kind, usedAi: g.usedAi }));
    await Business.updateOne({ _id: id }, { $set: { versions: generated.map((g) => g.doc), versionMeta: meta, picks: {} }, $unset: { generatingAt: "", draft: "" } });
    return { ok: true };
  } catch (e) {
    console.error("[choose] generation failed", e);
    await Business.updateOne({ _id: id }, { $unset: { generatingAt: "" } });
    return { ok: false };
  }
}

/** Save every choice as the owner makes it, so a refresh or the co-pilot sees the same state. */
export async function savePicks(id: string, picks: Picks): Promise<{ ok: boolean }> {
  await assertCanEdit(id);
  const parsed = PicksSchema.safeParse(picks);
  if (!parsed.success) return { ok: false };
  const res = await Business.updateOne({ _id: id }, { $set: { picks: parsed.data } });
  return { ok: res.matchedCount === 1 };
}

/** "This looks good": assemble the chosen parts into one draft and go to the final check. */
export async function finaliseChoice(id: string, picks: Picks): Promise<{ error: string } | void> {
  await assertCanEdit(id);
  const parsed = PicksSchema.safeParse(picks);
  if (!parsed.success) return { error: z.prettifyError(parsed.error) };
  const biz = await getOnboarding(id);
  if (!biz) return { error: "Business not found" };
  const doc = assemble(biz.versions, parsed.data);
  if (!doc) return { error: "Nothing to save" };
  // The chosen item descriptions become the items' notes, which the owner can see and edit in the menu.
  const { doc: withoutDescriptions, offerings } = moveDescriptionsToNotes(doc, biz.profile);
  const draft = tokeniseDoc(withoutDescriptions, biz.profile).doc;
  await Business.updateOne({ _id: id }, { $set: { picks: parsed.data, draft, "profile.offerings": offerings, status: advance(biz.status, "choose") }, $unset: { review: "", reviewingAt: "" } });
  redirect(stepPath(id, "review"));
}
