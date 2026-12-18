"use server";

import { assertCanEdit } from "@/lib/auth/owner";
import { redirect } from "next/navigation";
import { Business } from "@/lib/db/models";
import { getOnboarding } from "@/lib/data/onboarding";
import { advance, stepPath } from "@/lib/onboarding/steps";
import { reviewDraft } from "@/lib/site/consolidate";
import { slugCandidates } from "@/lib/site/slug";

const LOCK_MS = 90_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The final check, once per draft (finaliseChoice clears the report whenever the draft changes).
 * A lock stops a refresh from running it twice; the second caller waits for the first.
 */
export async function runReview(id: string): Promise<{ ok: boolean }> {
  await assertCanEdit(id);
  const biz = await getOnboarding(id);
  if (!biz?.draft) return { ok: false };
  if (biz.review) return { ok: true };

  const now = new Date();
  const claimed = await Business.findOneAndUpdate(
    { _id: id, $or: [{ reviewingAt: { $exists: false } }, { reviewingAt: null }, { reviewingAt: { $lt: new Date(now.getTime() - LOCK_MS) } }] },
    { $set: { reviewingAt: now } },
  );
  if (!claimed) {
    for (let waited = 0; waited < LOCK_MS; waited += 1500) {
      await sleep(1500);
      const b = await getOnboarding(id);
      if (b?.review) return { ok: true };
      if (b && !b.reviewingAt) break;
    }
    return { ok: false };
  }

  try {
    const { doc, report } = await reviewDraft(biz.draft, biz.profile, now);
    await Business.updateOne({ _id: id }, { $set: { draft: doc, review: report }, $unset: { reviewingAt: "" } });
    return { ok: true };
  } catch (e) {
    console.error("[review] failed", e);
    await Business.updateOne({ _id: id }, { $unset: { reviewingAt: "" } });
    return { ok: false };
  }
}

/** Put the checked draft live under a readable address, then show the owner their link. */
export async function publishSite(id: string): Promise<{ error: string } | void> {
  await assertCanEdit(id);
  const biz = await getOnboarding(id);
  if (!biz?.draft) return { error: "Nothing to publish yet" };
  if (!biz.review) return { error: "The final check hasn't finished yet" };

  let slug = biz.slug;
  if (slug.startsWith("draft-")) {
    for (const candidate of slugCandidates(biz.profile.name, biz.profile.city, id.slice(-6))) {
      if (!(await Business.exists({ slug: candidate, _id: { $ne: id } }))) {
        slug = candidate;
        break;
      }
    }
  }
  await Business.updateOne(
    { _id: id },
    { $set: { slug, site: biz.draft, status: advance(biz.status, "review"), publishedAt: biz.publishedAt ?? new Date() } },
  );
  redirect(stepPath(id, "published"));
}
