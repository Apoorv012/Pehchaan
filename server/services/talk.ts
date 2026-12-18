import "server-only";
import { withFallback } from "@/lib/ai/gemini";
import { db } from "@/lib/db/mongo";
import { Business, Interview } from "@/lib/db/models";
import { strings } from "@/lib/i18n";
import { aiInterviewTurn } from "@/lib/interview/ai";
import { applyAnswer, isDone, nextSlot, remainingSlots, scriptedQuestion, type Answer, type Turn } from "@/lib/interview/machine";
import { SLOTS, TALK_SLOTS, type TalkSlot } from "@/lib/interview/slots";
import { advance, stepPath } from "@/lib/onboarding/steps";
import { mergeProfile, type BusinessProfile } from "@/lib/profile/schema";
import { groupedHours } from "@/lib/site/helpers";
import { assertCanEdit, go, HttpError, type Ctx, type Go } from "../ctx";
import { getBusiness } from "./reads";

/** The interview step: the model proposes, code decides. */

export type TalkState = { turns: Turn[]; done: boolean; profile: BusinessProfile; usedAi?: boolean };

async function loadInterview(businessId: string) {
  await db();
  return Interview.findOne({ businessId }).lean();
}

/** Get the interview for this business, starting it with the first scripted question if needed. */
export async function getTalk(ctx: Ctx, id: string): Promise<TalkState | null> {
  await assertCanEdit(ctx, id);
  const biz = await getBusiness(ctx, id);
  if (!biz) return null;
  let iv = await loadInterview(id);
  if (!iv) {
    const first = nextSlot(biz.profile, []);
    const turns: Turn[] = first ? [scriptedQuestion(first, biz.profile.language)] : [];
    await Interview.create({ businessId: id, language: biz.profile.language, turns, done: !first });
    iv = await loadInterview(id);
  }
  return JSON.parse(JSON.stringify({ turns: iv!.turns, done: iv!.done, profile: biz.profile }));
}

/** What the owner's answer looks like in the chat thread. */
function ownerText(a: Answer, lang: "en" | "hi", profile: BusinessProfile): string {
  const t = strings(lang).talk;
  if (a.skip) return t.skipped;
  if (a.slot === "hours") return groupedHours({ ...profile, hours: a.hours }, lang).map((r) => `${r.label}: ${r.value}`).join("\n");
  return [...(a.values ?? []), a.text?.trim()].filter(Boolean).join(", ");
}

/** One turn: save the answer, update the profile, ask the next question (or finish). */
export async function answerTalk(ctx: Ctx, id: string, answer: Answer): Promise<TalkState> {
  await assertCanEdit(ctx, id);
  const biz = await getBusiness(ctx, id);
  const iv = await loadInterview(id);
  if (!biz || !iv) throw new HttpError(404, "Interview not found");
  if (!TALK_SLOTS.includes(answer?.slot)) throw new HttpError(400, "Unknown topic");
  const lang = biz.profile.language;
  const turns = iv.turns as Turn[];

  const lastQuestion = [...turns].reverse().find((t) => t.role === "agent");
  if (!lastQuestion || lastQuestion.slot !== answer.slot) throw new HttpError(409, "That question was already answered");

  const ownerTurn: Turn = { role: "owner", slot: answer.slot, mode: answer.mode, text: ownerText(answer, lang, biz.profile), skipped: answer.skip || undefined };
  const withAnswer = [...turns, ownerTurn];

  // Taps, the hours picker and skips are exact: no AI. Free text goes through the model when available.
  const isFreeText = !answer.skip && !!answer.text?.trim() && answer.slot !== "hours";
  // An answer about a list topic replaces that list (so "Change" doesn't pile up old answers).
  const base: BusinessProfile =
    !answer.skip && (answer.slot === "services" || answer.slot === "toneWords" || answer.slot === "testimonials") ? { ...biz.profile, [answer.slot]: [] } : biz.profile;
  const raw = applyAnswer(answer); // the owner's own words / taps, mapped exactly
  let profile = mergeProfile(base, raw);
  let aiNext: { slot: TalkSlot; text: string; options?: string[] } | null = null;
  let usedAi = false;

  if (isFreeText) {
    const open = remainingSlots(profile, withAnswer);
    const r = await withFallback(
      "interview turn",
      () => aiInterviewTurn({ profile: biz.profile, turns: withAnswer, answer: answer.text!, askedSlot: answer.slot, openSlots: open, lang }),
      () => null,
    );
    if (r.value) {
      usedAi = r.usedAi;
      const ex = { ...r.value.extracted, offerings: r.value.extracted.offerings?.map((o) => ({ id: "", ...o })) };
      const askedValue = (ex as Record<string, unknown>)[answer.slot];
      const aiGotAskedSlot = Array.isArray(askedValue) ? askedValue.length > 0 : Boolean(askedValue);
      // If the model extracted the topic we asked about, its cleaner version replaces the raw text
      // (otherwise lists like quotes would hold both). If it didn't, the owner's own words stay.
      profile = mergeProfile(aiGotAskedSlot ? base : profile, ex);
      if (r.value.nextSlot) aiNext = { slot: r.value.nextSlot, text: r.value.question, options: r.value.options };
    }
  }

  let nextTurns = withAnswer;
  const done = isDone(profile, withAnswer);
  if (!done) {
    const open = remainingSlots(profile, withAnswer);
    // Use the model's question only if code agrees that topic is still open, and never for hours.
    const q =
      aiNext && open.includes(aiNext.slot) && aiNext.slot !== "hours"
        ? { role: "agent" as const, slot: aiNext.slot, kind: SLOTS[aiNext.slot].kind, text: aiNext.text, options: aiNext.options?.length ? aiNext.options : SLOTS[aiNext.slot].options?.[lang] }
        : scriptedQuestion(open[0], lang);
    nextTurns = [...withAnswer, q];
  }

  await Promise.all([Business.updateOne({ _id: id }, { $set: { profile } }), Interview.updateOne({ businessId: id }, { $set: { turns: nextTurns, done } })]);
  return JSON.parse(JSON.stringify({ turns: nextTurns, done, profile, usedAi }));
}

/** "Change" on the summary card: ask about one topic again. */
export async function redoTalkSlot(ctx: Ctx, id: string, slot: TalkSlot): Promise<TalkState> {
  await assertCanEdit(ctx, id);
  const biz = await getBusiness(ctx, id);
  const iv = await loadInterview(id);
  if (!biz || !iv || !TALK_SLOTS.includes(slot)) throw new HttpError(404, "Interview not found");
  const turns = [...(iv.turns as Turn[]), scriptedQuestion(slot, biz.profile.language)];
  await Interview.updateOne({ businessId: id }, { $set: { turns, done: false } });
  return JSON.parse(JSON.stringify({ turns, done: false, profile: biz.profile }));
}

/** Leave the interview (from the summary) for the Menu step. */
export async function finishTalk(ctx: Ctx, id: string): Promise<Go> {
  await assertCanEdit(ctx, id);
  const biz = await getBusiness(ctx, id);
  if (!biz) throw new HttpError(404, "Business not found");
  await Business.updateOne({ _id: id }, { $set: { status: advance(biz.status, "talk") } });
  return go(stepPath(id, "menu"));
}
