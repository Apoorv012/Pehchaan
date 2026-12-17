import "server-only";
import { z } from "zod";
import { generateJson } from "@/lib/ai/gemini";
import type { Lang } from "@/lib/i18n";
import type { BusinessProfile } from "@/lib/profile/schema";
import { SLOTS, TALK_SLOTS, type TalkSlot } from "./slots";
import type { Turn } from "./machine";

/**
 * One model call per free-text answer: extract facts AND phrase the next question.
 * The model proposes; code disposes: extracted fields are merged through mergeProfile
 * (blank values ignored), and the proposed next slot is only used if code agrees it's still open.
 */

export const TurnOutputSchema = z.object({
  extracted: z.object({
    since: z.number().int().optional().describe("Year the business started, if said"),
    story: z.string().optional(),
    customers: z.string().optional(),
    differentiator: z.string().optional(),
    services: z.array(z.string()).optional(),
    testimonials: z.array(z.object({ quote: z.string(), author: z.string().optional() })).optional(),
    toneWords: z.array(z.string()).optional(),
    offerings: z.array(z.object({ name: z.string(), price: z.string().optional() })).optional().describe("Products/services with prices, only if the owner named them"),
  }),
  nextSlot: z.enum(TALK_SLOTS).nullable().describe("Which open topic to ask about next"),
  question: z.string().describe("The next question, short, warm, in the owner's language"),
  options: z.array(z.string()).max(6).optional().describe("Up to 6 short tap answers, if the question has natural choices"),
});
export type TurnOutput = z.infer<typeof TurnOutputSchema>;

const LANG_NAME: Record<Lang, string> = { en: "simple English", hi: "simple Hindi in Devanagari script (Hinglish words like 'shop', 'delivery' are fine)" };

function summarise(p: BusinessProfile): string {
  const facts: Record<string, unknown> = {
    name: p.name,
    category: p.category ?? p.categoryKey,
    city: p.city,
    since: p.since,
    customers: p.customers,
    differentiator: p.differentiator,
    services: p.services,
    story: p.story,
    toneWords: p.toneWords,
    offerings: p.offerings.map((o) => o.name),
  };
  return JSON.stringify(Object.fromEntries(Object.entries(facts).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length))));
}

export async function aiInterviewTurn(args: {
  profile: BusinessProfile;
  turns: Turn[];
  answer: string;
  askedSlot: TalkSlot;
  openSlots: TalkSlot[];
  lang: Lang;
}): Promise<TurnOutput> {
  const { profile, turns, answer, askedSlot, openSlots, lang } = args;
  const recent = turns
    .slice(-8)
    .map((t) => `${t.role === "agent" ? "You" : "Owner"}: ${t.text}`)
    .join("\n");
  const open = openSlots.map((s) => `- ${s}: ${SLOTS[s].why} (default question: "${SLOTS[s].question[lang]}")`).join("\n");

  return generateJson({
    schema: TurnOutputSchema,
    timeoutMs: 12_000,
    temperature: 0.5,
    system: `You interview a small Indian business owner to build their website, like a good agency would.
The owner is not tech-savvy. Be warm, brief, and ask ONE thing at a time. Never ask for things already known.
Extract only what the owner actually said. Never invent facts, numbers, prices or reviews.
Write the question in ${LANG_NAME[lang]}. Keep extracted values in the owner's own words and language.
If their answer mentions something worth a follow-up (e.g. "weddings" → bulk orders?), you may pick that open topic next and refer to what they said.
Never pick "hours" as nextSlot (the app shows a special hours picker for it); pick another open topic, or null if only hours is left.`,
    prompt: `Business so far: ${summarise(profile)}

Recent conversation:
${recent}

You just asked about "${askedSlot}". The owner answered:
"${answer}"

Open topics, most important first:
${open || "(none)"}

Return the facts from the answer in "extracted", then the next question about one open topic.`,
  });
}
