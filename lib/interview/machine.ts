import type { Lang } from "@/lib/i18n";
import { HoursSchema, type BusinessProfile, type Hours } from "@/lib/profile/schema";
import { REQUIRED_TALK, SLOTS, slotFilled, TALK_SLOTS, type InputKind, type TalkSlot } from "./slots";

/**
 * The interview state machine. Pure functions over (profile, turns), so it's easy to test
 * and the model never decides when the interview is over: code does.
 */

export const MAX_OWNER_TURNS = 10;

export type Turn =
  | { role: "agent"; text: string; slot: TalkSlot; kind: InputKind; options?: string[] }
  | { role: "owner"; text: string; slot: TalkSlot; mode: "voice" | "chat" | "tap"; skipped?: boolean };

export type Answer = {
  slot: TalkSlot;
  mode: "voice" | "chat" | "tap";
  text?: string; // typed or spoken
  values?: string[]; // tapped chips
  hours?: Hours; // hours widget
  skip?: boolean;
};

const ownerTurns = (turns: Turn[]) => turns.filter((t) => t.role === "owner");

/** How many times we've asked about a slot. A skip counts as "asked enough". */
export function timesAsked(turns: Turn[], slot: TalkSlot): number {
  if (ownerTurns(turns).some((t) => t.slot === slot && t.role === "owner" && t.skipped)) return Infinity;
  return turns.filter((t) => t.role === "agent" && t.slot === slot).length;
}

/** Slots still worth asking about, in order. Required ones get a second try; optional ones one. */
export function remainingSlots(p: BusinessProfile, turns: Turn[]): TalkSlot[] {
  return TALK_SLOTS.filter((s) => !slotFilled(p, s) && timesAsked(turns, s) < (REQUIRED_TALK.includes(s) ? 2 : 1));
}

export function isDone(p: BusinessProfile, turns: Turn[]): boolean {
  return remainingSlots(p, turns).length === 0 || ownerTurns(turns).length >= MAX_OWNER_TURNS;
}

export function nextSlot(p: BusinessProfile, turns: Turn[]): TalkSlot | null {
  return isDone(p, turns) ? null : remainingSlots(p, turns)[0];
}

/** The scripted question for a slot: used for the first question, for hours, and whenever the AI isn't available. */
export function scriptedQuestion(slot: TalkSlot, lang: Lang): Extract<Turn, { role: "agent" }> {
  const spec = SLOTS[slot];
  return { role: "agent", slot, kind: spec.kind, text: spec.question[lang], options: spec.options?.[lang] };
}

/** "१९८७" → "1987" */
const asciiDigits = (s: string) => s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));

/** Read a start year (or a count of years) out of free text. */
export function parseSince(text: string, now: Date = new Date()): Pick<BusinessProfile, "since" | "yearsRunning"> {
  const t = asciiDigits(text);
  const year = t.match(/\b(1[89]\d{2}|20\d{2})\b/);
  if (year && Number(year[1]) <= now.getFullYear()) return { since: Number(year[1]) };
  const count = t.match(/(\d{1,3})\s*(?:\+\s*)?(?:years?|yrs?|saal|sal|साल|वर्ष|baras|बरस)/i);
  if (count) return { since: now.getFullYear() - Number(count[1]) };
  return {};
}

const splitList = (text: string) =>
  text
    .split(/,|\n|;| aur | and | और /i)
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * Deterministic mapping of an answer onto the profile. Tapped chips and the hours widget always
 * go through here (no AI needed). Free text goes through here too when the AI is unavailable,
 * in which case the owner's own words become the value.
 */
export function applyAnswer(a: Answer, now: Date = new Date()): Partial<BusinessProfile> {
  if (a.skip) return {};
  const text = (a.text ?? "").trim();
  const list = a.values?.length ? a.values.filter((v) => !/^none of these$|^इनमें से कुछ नहीं$/i.test(v)) : splitList(text);
  const joined = a.values?.length ? [...a.values, text].filter(Boolean).join(", ") : text;
  switch (a.slot) {
    case "hours": {
      const parsed = HoursSchema.safeParse(a.hours);
      return parsed.success ? { hours: parsed.data } : {};
    }
    case "since":
      return parseSince(text, now);
    case "customers":
    case "differentiator":
    case "story":
      return joined ? { [a.slot]: joined } : {};
    case "services":
    case "toneWords":
      return { [a.slot]: list };
    case "testimonials":
      return text ? { testimonials: [{ quote: text }] } : {};
  }
}

/** Plain-language summary of what we learned, for the "Here's what I understood" card. */
export function understoodFacts(p: BusinessProfile): { slot: TalkSlot; value: string }[] {
  return TALK_SLOTS.filter((s) => slotFilled(p, s)).map((slot) => {
    switch (slot) {
      case "since":
        return { slot, value: p.since ? String(p.since) : `${p.yearsRunning} years` };
      case "hours":
        return { slot, value: "" }; // rendered by the hours summary component
      case "services":
      case "toneWords":
        return { slot, value: p[slot].join(", ") };
      case "testimonials":
        return { slot, value: p.testimonials.map((t) => `“${t.quote}”`).join(" ") };
      default:
        return { slot, value: p[slot] ?? "" };
    }
  });
}
