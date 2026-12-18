"use server";

import { assertCanEdit } from "@/lib/auth/owner";
import { z } from "zod";
import { PHOTO_URL } from "@/lib/photos";
import { describeAll, apply, ActionSchema, nextOfferingId, type Action } from "@/lib/copilot/actions";
import { interpret, type CopilotReply } from "@/lib/copilot/interpret";
import { db } from "@/lib/db/mongo";
import { Business, CopilotLog, type BusinessDoc } from "@/lib/db/models";
import { normaliseIndianMobile } from "@/lib/profile/phone";
import { HoursSchema, OfferingSchema, type Offering } from "@/lib/profile/schema";
import { TOGGLE_SECTIONS } from "@/lib/copilot/actions";

/**
 * Everything the dashboard saves. The public site reads the profile at render time (placeholders),
 * so saving here is all it takes for the live website to change.
 */

async function load(id: string): Promise<BusinessDoc | null> {
  await db();
  const b = await Business.findById(id).lean<BusinessDoc>();
  return b ? JSON.parse(JSON.stringify(b)) : null;
}

export type SaveResult = { ok: true } | { ok: false; errors: Record<string, string> };

const DetailsSchema = z.object({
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

export async function saveDetails(id: string, input: Details): Promise<SaveResult> {
  await assertCanEdit(id);
  const parsed = DetailsSchema.safeParse(input);
  const errors: Record<string, string> = {};
  if (!parsed.success) for (const i of parsed.error.issues) errors[String(i.path[0])] = "required";
  const phone = normaliseIndianMobile(input.phone);
  if (!phone) errors.phone = "phone";
  const whatsapp = input.whatsapp?.trim() ? normaliseIndianMobile(input.whatsapp) : phone;
  if (input.whatsapp?.trim() && !whatsapp) errors.whatsapp = "phone";
  if (Object.keys(errors).length || !parsed.success) return { ok: false, errors };
  const d = parsed.data;
  await db();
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
export async function saveOfferings(id: string, rows: Offering[]): Promise<SaveResult> {
  await assertCanEdit(id);
  const list = z.array(OfferingSchema).max(150).safeParse(rows.filter((r) => r.name.trim()));
  if (!list.success) return { ok: false, errors: { list: "invalid" } };
  const out: Offering[] = [];
  const seen = new Set<string>();
  for (const r of list.data) {
    const keep = /^o\d+$/.test(r.id) && !seen.has(r.id);
    const oid = keep ? r.id : nextOfferingId({ offerings: [...list.data.filter((x) => /^o\d+$/.test(x.id)), ...out] });
    seen.add(oid);
    out.push({ id: oid, name: r.name.trim(), ...(r.price?.trim() ? { price: r.price.trim() } : {}), ...(r.note?.trim() ? { note: r.note.trim(), ...(r.aiNote ? { aiNote: true } : {}) } : {}), ...(r.photo && PHOTO_URL.test(r.photo) ? { photo: r.photo } : {}), ...(r.featured ? { featured: true } : {}) });
  }
  await db();
  await Business.updateOne({ _id: id }, { $set: { "profile.offerings": out } });
  return { ok: true };
}

export async function saveHours(id: string, hours: unknown): Promise<SaveResult> {
  await assertCanEdit(id);
  const parsed = HoursSchema.safeParse(hours);
  if (!parsed.success) return { ok: false, errors: { hours: "invalid" } };
  await db();
  await Business.updateOne({ _id: id }, { $set: { "profile.hours": parsed.data } });
  return { ok: true };
}

export async function setSectionVisible(id: string, section: (typeof TOGGLE_SECTIONS)[number], show: boolean): Promise<SaveResult> {
  await assertCanEdit(id);
  if (!TOGGLE_SECTIONS.includes(section)) return { ok: false, errors: { section: "invalid" } };
  const biz = await load(id);
  if (!biz?.site) return { ok: false, errors: { site: "missing" } };
  const sections = biz.site.sections.map((s) => (s.type === section ? { ...s, hidden: !show } : s));
  await Business.updateOne({ _id: id }, { $set: { "site.sections": sections } });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Co-pilot
// ---------------------------------------------------------------------------

export type CopilotPlan = CopilotReply & { confirm?: string; logId?: string };

/** What did the owner ask for? Returns a checked action and the sentence to confirm it, or an answer. */
export async function askCopilot(id: string, utterance: string): Promise<CopilotPlan> {
  await assertCanEdit(id);
  const biz = await load(id);
  if (!biz) return { kind: "unsupported", reply: "Business not found" };
  const lang = biz.profile.language;
  const r = await interpret(utterance, biz.profile, biz.site, lang);
  const log = await CopilotLog.create({
    businessId: id,
    utterance,
    action: r.kind === "action" ? r.actions.map((a) => a.type).join("+") : r.kind,
    params: r.kind === "action" ? r.actions : undefined,
    outcome: r.kind === "action" ? "planned" : r.kind === "answer" ? "done" : "unsupported",
  });
  return r.kind === "action" ? { ...r, confirm: describeAll(r.actions, biz.profile, lang), logId: String(log._id) } : r;
}

export async function logOutcome(logId: string, outcome: "done" | "cancelled" | "failed"): Promise<void> {
  await db();
  const log = await CopilotLog.findById(logId, { businessId: 1 }).lean();
  if (!log?.businessId) return;
  await assertCanEdit(String(log.businessId));
  await CopilotLog.updateOne({ _id: logId }, { $set: { outcome } });
}

/** If the page can't be driven (element missing, tab closed mid-way), make the same change directly. */
export async function applyAction(id: string, action: Action): Promise<SaveResult> {
  await assertCanEdit(id);
  const parsed = ActionSchema.safeParse(action);
  if (!parsed.success) return { ok: false, errors: { action: "invalid" } };
  const biz = await load(id);
  if (!biz) return { ok: false, errors: { business: "missing" } };
  const { profile, site } = apply(parsed.data, biz.profile, biz.site);
  await Business.updateOne({ _id: id }, { $set: { profile, ...(site ? { site } : {}) } });
  return { ok: true };
}

/** Demo shop only: put the seeded data back, so every walkthrough starts the same. */
export async function resetDemoShop(id: string): Promise<SaveResult> {
  await assertCanEdit(id);
  const biz = await load(id);
  if (!biz?.isDemo) return { ok: false, errors: { demo: "not-demo" } };
  const { resetDemo } = await import("@/lib/db/seed");
  await resetDemo();
  return { ok: true };
}
