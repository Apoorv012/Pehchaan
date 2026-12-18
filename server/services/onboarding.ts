import "server-only";
import { Types } from "mongoose";
import { z } from "zod";
import { db } from "@/lib/db/mongo";
import { Business, type VersionMeta } from "@/lib/db/models";
import { itemsToOfferings, MenuItemSchema, type MenuItem } from "@/lib/menu/items";
import { parseBasics, type BasicsField } from "@/lib/onboarding/basics";
import { advance, stepPath } from "@/lib/onboarding/steps";
import { emptyProfile } from "@/lib/profile/schema";
import { assemble, PicksSchema, type Picks } from "@/lib/site/assemble";
import { reviewDraft } from "@/lib/site/consolidate";
import { generateVersions } from "@/lib/site/generate";
import { moveDescriptionsToNotes } from "@/lib/site/notes";
import { slugCandidates } from "@/lib/site/slug";
import { tokeniseDoc } from "@/lib/site/tokens";
import { applyRemovals, buildBrief, TraitsSchema, type StyleBrief, type TraitKey } from "@/lib/style/brief";
import { libraryFor, libraryTraits } from "@/lib/style/library";
import { assertCanEdit, go, HttpError, type Ctx, type Go } from "../ctx";
import { getBusiness } from "./reads";

/** The onboarding steps after the interview: Start, Basics, Menu, Look, Choose, Review, Publish. */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- Start ----------

/** Create a draft business for the logged-in owner, in the chosen language. Returns where to go next. */
export async function startOnboarding(ctx: Ctx, lang: "en" | "hi"): Promise<Go> {
  if (!ctx.accountId) throw new HttpError(401, "Log in first");
  await db();
  const _id = new Types.ObjectId();
  await Business.create({ _id, owner: ctx.accountId, slug: `draft-${_id}`, status: "basics", profile: emptyProfile(lang === "hi" ? "hi" : "en") });
  return go(stepPath(String(_id), "basics"));
}

// ---------- Basics ----------

export type BasicsState = { errors?: Partial<Record<BasicsField, true>>; values?: Record<string, string> };

/** Save the typed facts. Returns field errors, or where to go next. */
export async function saveBasics(ctx: Ctx, id: string, values: Record<string, string>): Promise<BasicsState | Go> {
  await assertCanEdit(ctx, id);
  const result = parseBasics(values);
  if (!result.ok) return { errors: result.errors, values };

  const biz = await getBusiness(ctx, id);
  if (!biz) return { errors: {}, values };
  const set: Record<string, unknown> = { status: advance(biz.status, "basics") };
  for (const [k, v] of Object.entries(result.patch)) set[`profile.${k}`] = v;
  const unset: Record<string, ""> = {};
  for (const k of ["ownerName", "category", "whatsapp", "landmark"] as const) if (result.patch[k] === undefined) unset[`profile.${k}`] = "";
  await Business.updateOne({ _id: id }, { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) });
  return go(stepPath(id, "talk"));
}

// ---------- Menu ----------

const ItemsSchema = z.array(MenuItemSchema).max(100);

/** Save the list the owner confirmed as their offerings. */
export async function saveMenu(ctx: Ctx, id: string, items: MenuItem[]): Promise<{ error: string } | Go> {
  await assertCanEdit(ctx, id);
  const parsed = ItemsSchema.safeParse((Array.isArray(items) ? items : []).filter((i) => i?.name?.trim()));
  if (!parsed.success) return { error: z.prettifyError(parsed.error) };
  const biz = await getBusiness(ctx, id);
  if (!biz) return { error: "Business not found" };
  const offerings = itemsToOfferings(parsed.data, biz.profile.offerings);
  await Business.updateOne({ _id: id }, { $set: { "profile.offerings": offerings, status: advance(biz.status, "menu") } });
  return go(stepPath(id, "look"));
}

// ---------- Look ----------

export const LookInput = z.object({
  liked: z.array(z.string()).max(40),
  examples: z.array(TraitsSchema).max(10), // from their own links/screenshots, already analysed
  description: z.string().max(1500).optional(),
  descriptionTraits: TraitsSchema.optional(),
  removed: z.array(z.string()).max(40),
  siteLanguage: z.enum(["en", "hi"]),
});
export type LookInput = z.infer<typeof LookInput>;

/**
 * Build the style brief from everything the owner showed us (code vote, see lib/style/brief.ts) and save it.
 * Library traits are looked up here by id, so the client can't inject arbitrary "library" traits.
 */
export async function saveLook(ctx: Ctx, id: string, input: LookInput): Promise<{ error: string } | Go> {
  await assertCanEdit(ctx, id);
  const parsed = LookInput.safeParse(input);
  if (!parsed.success) return { error: z.prettifyError(parsed.error) };
  const biz = await getBusiness(ctx, id);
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
  return go(stepPath(id, "choose"));
}

// ---------- Choose ----------

const VERSIONS_LOCK_MS = 120_000;

/**
 * Make the 3 versions (once). A lock on the business stops a refresh or a second tab from
 * starting a second generation; they wait for the first one instead.
 */
export async function makeVersions(ctx: Ctx, id: string, opts: { again?: boolean } = {}): Promise<{ ok: boolean }> {
  await assertCanEdit(ctx, id);
  const biz = await getBusiness(ctx, id);
  if (!biz) return { ok: false };
  if (biz.versions.length === 3 && !opts?.again) return { ok: true };

  const now = new Date();
  const claimed = await Business.findOneAndUpdate(
    { _id: id, $or: [{ generatingAt: { $exists: false } }, { generatingAt: null }, { generatingAt: { $lt: new Date(now.getTime() - VERSIONS_LOCK_MS) } }] },
    { $set: { generatingAt: now } },
  );
  if (!claimed) {
    // Someone else is generating: wait for it.
    for (let waited = 0; waited < VERSIONS_LOCK_MS; waited += 1500) {
      await sleep(1500);
      const b = await getBusiness(ctx, id);
      if (b && !b.generatingAt && b.versions.length === 3) return { ok: true };
    }
    return { ok: false };
  }

  try {
    const generated = await generateVersions(biz.profile, biz.styleBrief as StyleBrief | undefined, `${id}${opts?.again ? now.getTime() : ""}`);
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
export async function savePicks(ctx: Ctx, id: string, picks: Picks): Promise<{ ok: boolean }> {
  await assertCanEdit(ctx, id);
  const parsed = PicksSchema.safeParse(picks);
  if (!parsed.success) return { ok: false };
  const res = await Business.updateOne({ _id: id }, { $set: { picks: parsed.data } });
  return { ok: res.matchedCount === 1 };
}

/** "This looks good": assemble the chosen parts into one draft for the final check. */
export async function finaliseChoice(ctx: Ctx, id: string, picks: Picks): Promise<{ error: string } | Go> {
  await assertCanEdit(ctx, id);
  const parsed = PicksSchema.safeParse(picks);
  if (!parsed.success) return { error: z.prettifyError(parsed.error) };
  const biz = await getBusiness(ctx, id);
  if (!biz) return { error: "Business not found" };
  const doc = assemble(biz.versions, parsed.data);
  if (!doc) return { error: "Nothing to save" };
  // The chosen item descriptions become the items' notes, which the owner can see and edit in the menu.
  const { doc: withoutDescriptions, offerings } = moveDescriptionsToNotes(doc, biz.profile);
  const draft = tokeniseDoc(withoutDescriptions, biz.profile).doc;
  await Business.updateOne({ _id: id }, { $set: { picks: parsed.data, draft, "profile.offerings": offerings, status: advance(biz.status, "choose") }, $unset: { review: "", reviewingAt: "" } });
  return go(stepPath(id, "review"));
}

// ---------- Review and publish ----------

const REVIEW_LOCK_MS = 90_000;

/**
 * The final check, once per draft (finaliseChoice clears the report whenever the draft changes).
 * A lock stops a refresh from running it twice; the second caller waits for the first.
 */
export async function runReview(ctx: Ctx, id: string): Promise<{ ok: boolean }> {
  await assertCanEdit(ctx, id);
  const biz = await getBusiness(ctx, id);
  if (!biz?.draft) return { ok: false };
  if (biz.review) return { ok: true };

  const now = new Date();
  const claimed = await Business.findOneAndUpdate(
    { _id: id, $or: [{ reviewingAt: { $exists: false } }, { reviewingAt: null }, { reviewingAt: { $lt: new Date(now.getTime() - REVIEW_LOCK_MS) } }] },
    { $set: { reviewingAt: now } },
  );
  if (!claimed) {
    for (let waited = 0; waited < REVIEW_LOCK_MS; waited += 1500) {
      await sleep(1500);
      const b = await getBusiness(ctx, id);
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

/** Put the checked draft live under a readable address. */
export async function publishSite(ctx: Ctx, id: string): Promise<{ error: string } | Go> {
  await assertCanEdit(ctx, id);
  const biz = await getBusiness(ctx, id);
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
  await Business.updateOne({ _id: id }, { $set: { slug, site: biz.draft, status: advance(biz.status, "review"), publishedAt: biz.publishedAt ?? new Date() } });
  return go(stepPath(id, "published"));
}
