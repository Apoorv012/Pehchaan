import "server-only";
import { z } from "zod";
import { generateJson, withFallback } from "@/lib/ai/gemini";
import type { BusinessProfile } from "@/lib/profile/schema";
import { acceptRewrite, applyCopy, copyEntries, copyIssues, runChecks, type CheckItem, type ReviewReport } from "./checks";
import { factsFor, LANG_NAME } from "./generate";
import type { SiteDoc } from "./schema";

const OutputSchema = z.object({
  texts: z.array(z.object({ key: z.string(), text: z.string() })),
});

const ISSUE_TEXT: Record<string, string> = {
  "too-long": "too long",
  "unknown-number": "a number the owner never gave us: remove it or use a placeholder",
  "unknown-price": "a price that isn't from the owner's list: use {{price:<id>}} or remove it",
  "unknown-phone": "a phone number: remove it, the site shows the number itself",
  "unknown-token": "a placeholder we can't fill: remove it",
  "hidden-owner": "the owner's name, which they asked us not to show: remove it",
};

function prompt(doc: SiteDoc, p: BusinessProfile, entries: { key: string; text: string }[], issues: ReturnType<typeof copyIssues>): string {
  const sections = [...new Set(doc.sections.map((s) => s.type))].join(", ");
  return `This one-page website for a local shop was put together from sections of three different drafts, so the wording may not sound like one voice: tone, person ("I" vs "we"), language and level of formality can differ between sections, and some lines may repeat each other.

Rewrite the copy so the whole site reads as one voice, written by one person for this shop. Section order: ${sections}.

What we know (the only facts you may use):
${factsFor(p)}

Rules:
- Language: ${LANG_NAME[p.siteLanguage ?? p.language]}. Every text in that language.
- Change as little as possible. Only rewrite a text if it clashes with the rest (different person, tone, formality or language), repeats another text, or is listed under "These need fixing". Most good texts should come back unchanged.
- Never make a text more generic. Keep specific, vivid details ("baked fresh every morning"); no clichés like "Welcome to …", "one-stop shop", "quality you can trust".
- Keep each text's meaning and job (a heading stays a short heading, a button label stays 1-3 words). Same length or shorter.
- Pick one person for the whole site: "we" (the shop) unless most texts already use "I".
- Don't repeat the same sentence or claim in two places; vary it.
- Keep placeholders exactly as written ({{name}}, {{since}}, {{offering:o1}} …). Never replace a placeholder with its value. {{yearsRunning}} only means years in business and is always followed by "years".
- Never add facts, numbers, prices, awards or claims that aren't above.
- Return every key below exactly once, with its new text (or the same text if it is already right).
${issues.length ? `\nThese need fixing:\n${issues.map((i) => `- ${i.key}: ${ISSUE_TEXT[i.issue] ?? i.issue} (${i.detail})`).join("\n")}\n` : ""}
Texts (key → text):
${entries.map((e) => `${e.key} → ${e.text}`).join("\n")}`;
}

/**
 * The final check. AI makes the wording consistent and fixes what code found; every rewrite is
 * checked again and dropped if it breaks a rule; then code applies its own fixes and writes the
 * owner's checklist. Without a key (or if the AI fails) only the code checks run.
 */
export async function reviewDraft(doc: SiteDoc, p: BusinessProfile, now = new Date()): Promise<{ doc: SiteDoc; report: ReviewReport }> {
  const entries = copyEntries(doc);
  const before = copyIssues(doc, p, now);

  const ai = await withFallback(
    "consolidate",
    async () => {
      const out = await generateJson({
        schema: OutputSchema,
        system: "You are the senior copy editor at a small studio that makes websites for local Indian shops.",
        prompt: prompt(doc, p, entries, before),
        timeoutMs: 40_000,
        temperature: 0.4,
      });
      const original = new Map(entries.map((e) => [e.key, e.text]));
      const accepted = new Map<string, string>();
      let rejected = 0;
      for (const { key, text } of out.texts) {
        const was = original.get(key);
        if (was === undefined || text.trim() === was) continue;
        if (acceptRewrite(was, text, key, p, now)) accepted.set(key, text.trim());
        else rejected++;
      }
      return { accepted, rejected };
    },
    () => ({ accepted: new Map<string, string>(), rejected: 0 }),
  );

  const rewritten = applyCopy(doc, ai.value.accepted);
  const tone: CheckItem = ai.usedAi
    ? { key: "tone", status: ai.value.accepted.size ? "fixed" : "ok", count: ai.value.accepted.size || undefined }
    : { key: "tone", status: "warn" };
  const checked = runChecks(rewritten, p, { now, before, tone });
  if (ai.value.rejected) console.info(`[review] kept the original for ${ai.value.rejected} AI rewrite(s) that broke a rule`);
  return { doc: checked.doc, report: { checkedAt: now.toISOString(), usedAi: ai.usedAi, items: checked.items } };
}
