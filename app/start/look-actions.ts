"use server";

import { assertCanEdit } from "@/lib/auth/owner";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Business } from "@/lib/db/models";
import { getOnboarding } from "@/lib/data/onboarding";
import { advance, stepPath } from "@/lib/onboarding/steps";
import { applyRemovals, buildBrief, TraitsSchema, type TraitKey } from "@/lib/style/brief";
import { libraryFor, libraryTraits } from "@/lib/style/library";

const LookInput = z.object({
  liked: z.array(z.string()).max(40),
  examples: z.array(TraitsSchema).max(10), // from their own links/screenshots, already analysed
  description: z.string().max(1500).optional(),
  descriptionTraits: TraitsSchema.optional(),
  removed: z.array(z.string()).max(40),
  siteLanguage: z.enum(["en", "hi"]),
});
export type LookInput = z.infer<typeof LookInput>;

/**
 * Build the style brief from everything the owner showed us (code vote, see lib/style/brief.ts),
 * save it, and move to Choose, which generates the 3 versions. Library traits are looked up
 * server-side by id, so the client can't inject arbitrary "library" traits.
 */
export async function saveLook(id: string, input: LookInput): Promise<{ error: string } | void> {
  await assertCanEdit(id);
  const parsed = LookInput.safeParse(input);
  if (!parsed.success) return { error: z.prettifyError(parsed.error) };
  const biz = await getOnboarding(id);
  if (!biz) return { error: "Business not found" };
  const { liked, examples, description, descriptionTraits, removed, siteLanguage } = parsed.data;

  let traits = [...libraryTraits(liked), ...examples, ...(descriptionTraits ? [descriptionTraits, descriptionTraits] : [])]; // their own words count double
  // "Surprise me": nothing chosen, so start from the looks made for their kind of business.
  if (!traits.length) traits = libraryFor(biz.profile.categoryKey).slice(0, 3).map((i) => i.traits);
  const brief = applyRemovals(buildBrief(traits, description), removed as TraitKey[]);

  await Business.updateOne(
    { _id: id },
    {
      $set: { styleBrief: brief, likedInspiration: liked, "profile.siteLanguage": siteLanguage, status: advance(biz.status, "look"), versions: [], picks: {} },
      $unset: { draft: "" },
    },
  );
  redirect(stepPath(id, "choose"));
}
