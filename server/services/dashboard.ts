import "server-only";
import { z } from "zod";
import { generateJson, withFallback } from "@/lib/ai/gemini";
import { ActionSchema, apply, describeAll, nextOfferingId, TOGGLE_SECTIONS, type Action } from "@/lib/copilot/actions";
import { interpret, type CopilotReply } from "@/lib/copilot/interpret";
import { db } from "@/lib/db/mongo";
import { Business, CopilotLog, type BusinessDoc } from "@/lib/db/models";
import { PHOTO_URL } from "@/lib/photos";
import { normaliseIndianMobile } from "@/lib/profile/phone";
import { HoursSchema, OfferingSchema, type BusinessProfile, type Offering } from "@/lib/profile/schema";
import { runChecks } from "@/lib/site/checks";
import { applyImprovement, ImproveSchema, improvePrompt, type ImproveResult } from "@/lib/site/improve";
import { SiteDocSchema, type SiteDoc } from "@/lib/site/schema";
import { tokeniseDoc } from "@/lib/site/tokens";
import { assertCanEdit, HttpError, replyLang, type Ctx } from "../ctx";

/**
 * Everything the dashboard and the site editor save. The public site reads the profile at render
 * time (placeholders), so saving here is all it takes for the live website to change.
 */

async function load(id: string): Promise<BusinessDoc | null> {
  await db();
  const b = await Business.findById(id).lean<BusinessDoc>();
  return b ? JSON.parse(JSON.stringify(b)) : null;
}

export type SaveResult = { ok: true } | { ok: false; errors: Record<string, string> };

export const DetailsSchema = z.object({
  name: z.string().trim().min(1, "name"),
  ownerName: z.string().trim().optional(),
  showOwnerName: z.boolean(),
  phone: z.string().trim(),
  whatsapp: z.string().trim().optional(),
  address: z.string().trim().min(1, "address"),
  city: z.string().trim().min(1, "city"),
  landmark: z.string().trim().optional(),
});
export type Details = z.infer<typeof DetailsSchema>;

export async function saveDetails(ctx: Ctx, id: string, input: Details): Promise<SaveResult> {
  await assertCanEdit(ctx, id);
  const parsed = DetailsSchema.safeParse(input);
  const errors: Record<string, string> = {};
  if (!parsed.success) for (const i of parsed.error.issues) errors[String(i.path[0])] = "required";
  const phone = normaliseIndianMobile(String(input?.phone ?? ""));
  if (!phone) errors.phone = "phone";
  const whatsapp = input?.whatsapp?.trim() ? normaliseIndianMobile(input.whatsapp) : phone;
  if (input?.whatsapp?.trim() && !whatsapp) errors.whatsapp = "phone";
  if (Object.keys(errors).length || !parsed.success) return { ok: false, errors };
  const d = parsed.data;
  await Business.updateOne(
    { _id: id },
    {
      $set: {
        "profile.name": d.name,
        "profile.ownerName": d.ownerName || undefined,
        "profile.showOwnerName": d.showOwnerName,
        "profile.phone": phone,
        "profile.whatsapp": whatsapp,
        "profile.address": d.address,
        "profile.city": d.city,
        "profile.landmark": d.landmark || undefined,
      },
    },
  );
  return { ok: true };
}

/** Keeps each item's id (copy on the site points at it: {{price:o3}}), gives new rows fresh ids, drops blank rows. */
export async function saveOfferings(ctx: Ctx, id: string, rows: Offering[]): Promise<SaveResult> {
  await assertCanEdit(ctx, id);
  const list = z.array(OfferingSchema).max(150).safeParse((Array.isArray(rows) ? rows : []).filter((r) => r?.name?.trim()));
  if (!list.success) return { ok: false, errors: { list: "invalid" } };
  const out: Offering[] = [];
  const seen = new Set<string>();
  for (const r of list.data) {
    const keep = /^o\d+$/.test(r.id) && !seen.has(r.id);
    const oid = keep ? r.id : nextOfferingId({ offerings: [...list.data.filter((x) => /^o\d+$/.test(x.id)), ...out] });
    seen.add(oid);
    out.push({ id: oid, name: r.name.trim(), ...(r.price?.trim() ? { price: r.price.trim() } : {}), ...(r.note?.trim() ? { note: r.note.trim(), ...(r.aiNote ? { aiNote: true } : {}) } : {}), ...(r.photo && PHOTO_URL.test(r.photo) ? { photo: r.photo } : {}), ...(r.featured ? { featured: true } : {}) });
  }
  await Business.updateOne({ _id: id }, { $set: { "profile.offerings": out } });
  return { ok: true };
}

export async function saveHours(ctx: Ctx, id: string, hours: unknown): Promise<SaveResult> {
  await assertCanEdit(ctx, id);
  const parsed = HoursSchema.safeParse(hours);
  if (!parsed.success) return { ok: false, errors: { hours: "invalid" } };
  await Business.updateOne({ _id: id }, { $set: { "profile.hours": parsed.data } });
  return { ok: true };
}

export async function setSectionVisible(ctx: Ctx, id: string, section: (typeof TOGGLE_SECTIONS)[number], show: boolean): Promise<SaveResult> {
  await assertCanEdit(ctx, id);
  if (!TOGGLE_SECTIONS.includes(section)) return { ok: false, errors: { section: "invalid" } };
  const biz = await load(id);
  if (!biz?.site) return { ok: false, errors: { site: "missing" } };
  const sections = biz.site.sections.map((s) => (s.type === section ? { ...s, hidden: !show } : s));
  await Business.updateOne({ _id: id }, { $set: { "site.sections": sections } });
  return { ok: true };
}

// ---------- Co-pilot ----------

export type CopilotPlan = CopilotReply & { confirm?: string; logId?: string };

/** What did the owner ask for? Returns a checked action and the sentence to confirm it, or an answer. */
export async function askCopilot(ctx: Ctx, id: string, utterance: string): Promise<CopilotPlan> {
  await assertCanEdit(ctx, id);
  const biz = await load(id);
  if (!biz) return { kind: "unsupported", reply: "Business not found" };
  const lang = replyLang(ctx, biz.profile.language); // the language the dashboard is shown in
  const r = await interpret(String(utterance ?? "").slice(0, 1000), biz.profile, biz.site, lang);
  const log = await CopilotLog.create({
    businessId: id,
    utterance,
    action: r.kind === "action" ? r.actions.map((a) => a.type).join("+") : r.kind,
    params: r.kind === "action" ? r.actions : undefined,
    outcome: r.kind === "action" ? "planned" : r.kind === "answer" ? "done" : "unsupported",
  });
  return r.kind === "action" ? { ...r, confirm: describeAll(r.actions, biz.profile, lang), logId: String(log._id) } : r;
}

export async function logOutcome(ctx: Ctx, logId: string, outcome: "done" | "cancelled" | "failed"): Promise<void> {
  if (!["done", "cancelled", "failed"].includes(outcome)) throw new HttpError(400, "Unknown outcome");
  await db();
  const log = await CopilotLog.findById(logId, { businessId: 1 }).lean();
  if (!log?.businessId) return;
  await assertCanEdit(ctx, String(log.businessId));
  await CopilotLog.updateOne({ _id: logId }, { $set: { outcome } });
}

/** If the page can't be driven (element missing, tab closed mid-way), make the same change directly. */
export async function applyAction(ctx: Ctx, id: string, action: Action): Promise<SaveResult> {
  await assertCanEdit(ctx, id);
  const parsed = ActionSchema.safeParse(action);
  if (!parsed.success) return { ok: false, errors: { action: "invalid" } };
  const biz = await load(id);
  if (!biz) return { ok: false, errors: { business: "missing" } };
  const { profile, site } = apply(parsed.data, biz.profile, biz.site);
  await Business.updateOne({ _id: id }, { $set: { profile, ...(site ? { site } : {}) } });
  return { ok: true };
}

/** Demo shop only: put the seeded data back, so every walkthrough starts the same. */
export async function resetDemoShop(ctx: Ctx, id: string): Promise<SaveResult> {
  await assertCanEdit(ctx, id);
  const biz = await load(id);
  if (!biz?.isDemo) return { ok: false, errors: { demo: "not-demo" } };
  const { resetDemo } = await import("@/lib/db/seed");
  await resetDemo();
  return { ok: true };
}

// ---------- Site editor ----------

async function loadPublished(ctx: Ctx, id: string) {
  await assertCanEdit(ctx, id);
  await db();
  const biz = await Business.findById(id, { profile: 1, site: 1, slug: 1 }).lean<Pick<BusinessDoc, "profile" | "site" | "slug">>();
  if (!biz?.site) throw new HttpError(404, "No published site");
  return biz;
}

/** The owner's wish, for the whole site or one section, applied to the editor's working copy (not saved). */
export async function improveSite(ctx: Ctx, id: string, working: SiteDoc, wish: string, scopeId: string | null): Promise<ImproveResult | { error: "no-ai" | "empty" | "bad" }> {
  const biz = await loadPublished(ctx, id);
  const doc = SiteDocSchema.safeParse(working);
  if (!doc.success) return { error: "bad" };
  const text = String(wish ?? "").trim().slice(0, 600);
  if (!text) return { error: "empty" };
  const scope = scopeId ? (doc.data.sections.find((s) => s.id === scopeId) ?? null) : null;
  const lang = replyLang(ctx, biz.profile.language);
  const { value, usedAi } = await withFallback(
    "improve",
    () => generateJson({ schema: ImproveSchema, prompt: improvePrompt(doc.data, biz.profile, text, scope, lang), timeoutMs: 30_000 }),
    () => null,
  );
  if (!usedAi || !value) return { error: "no-ai" };
  return applyImprovement(doc.data, value, biz.profile as BusinessProfile, scope?.id ?? null);
}

/** "Publish changes": the editor's copy goes live after the same checks as a new site. */
export async function publishEdits(ctx: Ctx, id: string, working: SiteDoc): Promise<{ ok: true } | { error: "bad" }> {
  const biz = await loadPublished(ctx, id);
  const parsed = SiteDocSchema.safeParse(working);
  if (!parsed.success) return { error: "bad" };
  const doc = runChecks(tokeniseDoc(parsed.data, biz.profile).doc, biz.profile).doc;
  await Business.updateOne({ _id: id }, { $set: { site: doc } });
  return { ok: true };
}

/** For the editor's "start again" button. */
export async function liveSite(ctx: Ctx, id: string): Promise<SiteDoc> {
  return (await loadPublished(ctx, id)).site!;
}
