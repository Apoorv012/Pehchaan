import { z } from "zod";
import type { BusinessProfile } from "@/lib/profile/schema";
import { runChecks } from "./checks";
import { factsFor, LANG_NAME } from "./generate";
import { FONT_KEYS, LAYOUTS, SECTION_ORDER, SectionSchema, ThemeSchema, type Section, type SectionType, type SiteDoc, type Theme } from "./schema";
import { tokeniseDoc } from "./tokens";

/**
 * "Tell the AI what you don't like": the owner writes a wish for one section or the whole site,
 * the model proposes changes, and code decides what is allowed. Every changed section must still
 * match its schema, facts become placeholders again, and the usual checks (contrast, lengths,
 * fonts) run on the result. Reviews are never invented for the live site: a request for reviews
 * gives sample ones for the preview only, clearly marked, and they are never saved.
 */

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

/** What the model returns. Flat with optional fields; content as JSON text so one schema fits every section type. */
export const ImproveSchema = z.object({
  reply: z.string().describe("One or two short sentences to the owner, in their language: what you changed. If nothing could be done, say why."),
  sections: z
    .array(
      z.object({
        id: z.string().describe("The section's id from the list. For a new section, use its type as the id."),
        type: z.enum(SECTION_ORDER as [SectionType, ...SectionType[]]).optional().describe("Only when adding a section the site doesn't have"),
        layout: z.enum(LAYOUTS).optional(),
        hidden: z.boolean().optional(),
        contentJson: z.string().optional().describe("The section's full new content as JSON, same shape as shown. Omit to keep the words."),
      }),
    )
    .default([]),
  theme: z
    .object({
      palette: z.object({ bg: hex, surface: hex, text: hex, muted: hex, primary: hex, primaryText: hex, accent: hex }).partial().optional(),
      headingFont: z.enum(FONT_KEYS).optional(),
      bodyFont: z.enum(FONT_KEYS).optional(),
      radius: z.enum(["none", "soft", "round"]).optional(),
      buttonStyle: z.enum(["solid", "outline", "pill"]).optional(),
      spacing: z.enum(["compact", "comfortable", "airy"]).optional(),
    })
    .optional(),
  sampleReviews: z
    .array(z.object({ quote: z.string(), author: z.string() }))
    .max(4)
    .default([])
    .describe("Only if the owner asks for reviews/testimonials to see how they look: realistic sample ones. They are shown in the preview only, never published."),
});
export type ImproveRaw = z.infer<typeof ImproveSchema>;

export type ImproveResult = {
  doc: SiteDoc;
  reply: string;
  changed: string[]; // section ids (and "theme") that actually changed
  rejected: string[]; // proposed changes that didn't pass the checks
  sampleReviews: { quote: string; author: string }[];
};

const ORDER = (t: SectionType) => SECTION_ORDER.indexOf(t);

/** Apply the model's proposal to the doc, keeping only what is valid. Pure: unit-tested without AI. */
export function applyImprovement(doc: SiteDoc, raw: ImproveRaw, p: BusinessProfile, scope: string | null, now = new Date()): ImproveResult {
  const changed: string[] = [];
  const rejected: string[] = [];
  let sections = [...doc.sections];

  for (const ch of raw.sections) {
    const at = sections.findIndex((s) => s.id === ch.id || (ch.type && s.type === ch.type));
    const current = at >= 0 ? sections[at] : undefined;
    if (scope && current?.id !== scope) {
      rejected.push(ch.id); // asked about one section: leave the others alone
      continue;
    }
    // A new section: only a type the site doesn't have yet, never a second hero or footer.
    if (!current && (!ch.type || ch.type === "hero" || ch.type === "footer" || !ch.contentJson)) {
      rejected.push(ch.id);
      continue;
    }
    let content: unknown = current?.content;
    if (ch.contentJson) {
      try {
        content = JSON.parse(ch.contentJson);
      } catch {
        rejected.push(ch.id);
        continue;
      }
    }
    const type = current?.type ?? ch.type!;
    const layout = type === "footer" && ch.layout === "C" ? "A" : (ch.layout ?? current?.layout ?? "A");
    const parsed = SectionSchema.safeParse({ id: current?.id ?? type, type, layout, hidden: ch.hidden ?? current?.hidden, content });
    if (!parsed.success) {
      rejected.push(ch.id);
      continue;
    }
    const next: Section = parsed.data;
    if (current && JSON.stringify(current) === JSON.stringify(next)) continue;
    if (current) sections[at] = next;
    else {
      // Insert where it belongs in the usual order, before the first section that comes after it.
      const before = sections.findIndex((s) => ORDER(s.type) > ORDER(type));
      sections = before < 0 ? [...sections, next] : [...sections.slice(0, before), next, ...sections.slice(before)];
    }
    changed.push(next.id);
  }

  let theme: Theme = doc.theme;
  if (raw.theme && !scope) {
    const t = raw.theme;
    const candidate = {
      ...theme,
      palette: { ...theme.palette, ...(t.palette ?? {}) },
      fonts: { ...theme.fonts, ...(t.headingFont ? { heading: t.headingFont } : {}), ...(t.bodyFont ? { body: t.bodyFont } : {}) },
      ...(t.radius ? { radius: t.radius } : {}),
      ...(t.buttonStyle ? { buttonStyle: t.buttonStyle } : {}),
      ...(t.spacing ? { spacing: t.spacing } : {}),
    };
    const ok = ThemeSchema.safeParse(candidate);
    if (ok.success && JSON.stringify(ok.data) !== JSON.stringify(theme)) {
      theme = ok.data;
      changed.push("theme");
    } else if (!ok.success) rejected.push("theme");
  }

  // Same guarantees as a freshly made site: facts as placeholders, readable colours, sane lengths.
  const tokenised = tokeniseDoc({ ...doc, theme, sections }, p, now).doc;
  const { doc: checked } = runChecks(tokenised, p, { now });
  return { doc: checked, reply: raw.reply, changed, rejected, sampleReviews: raw.sampleReviews };
}

function describeDoc(doc: SiteDoc): string {
  const sections = doc.sections.map((s) => `- id "${s.id}", type ${s.type}, layout ${s.layout}${s.hidden ? ", HIDDEN" : ""}\n  content: ${JSON.stringify(s.content)}`).join("\n");
  const missing = SECTION_ORDER.filter((t) => t !== "hero" && t !== "footer" && !doc.sections.some((s) => s.type === t));
  return `Theme: ${JSON.stringify(doc.theme)}\nSections, top to bottom:\n${sections}${missing.length ? `\nSections the site could add: ${missing.join(", ")}` : ""}`;
}

/** `replyLang`: the language the owner is using the app in (the website's own language can differ). */
export function improvePrompt(doc: SiteDoc, p: BusinessProfile, wish: string, scope: Section | null, replyLang: "en" | "hi" = p.language): string {
  const lang = p.siteLanguage ?? p.language;
  return `You are helping a small shop owner in India improve their website. They are not technical.

What the owner wants${scope ? ` for the "${scope.type}" section (id "${scope.id}") only` : " for the whole website"}:
"${wish}"

The business:
${factsFor(p)}

The website now:
${describeDoc(doc)}

Rules:
- Do what the owner asked, and only that. Change as little else as possible.
- In your reply, use plain words the owner uses: "top banner", "your story", "colours", "menu". Never technical words like hero, section, theme, palette, layout or CTA.${scope ? `\n- Only change section "${scope.id}". Return just that section.` : ""}
- Write the reply in ${LANG_NAME[replyLang]}.
- Write website text in ${LANG_NAME[lang]}. Keep sentences short and warm, like the owner talking. No clichés ("Welcome to", "look no further").
- Use the placeholders shown above for facts (name, city, years, items, prices). Never invent prices, numbers, awards or facts the business didn't give.
- Layouts are A, B or C (footer: A or B). To hide a section set hidden true; to show it, false.
- To add a section the site doesn't have, give its type and full contentJson in the same shape as similar sections.
- contentJson must be the section's complete content as JSON, in exactly the shape shown (same keys).
- Names, prices, hours, phone, address, photos and reviews come from the owner's details, not from section text: don't write them into content.
- Colours: only change them if asked. Keep text readable on its background.
- Fonts must be one of: ${FONT_KEYS.join(", ")}.
- If they ask for reviews or testimonials: ${p.testimonials.length ? "they already have real ones, so give no sampleReviews; just make sure the reviews section is shown" : "give up to 3 realistic sampleReviews so they can see how it looks (and add or show the testimonials section)"}. Never put reviews into section content.
- If the wish can't be done on the website (e.g. it's about prices, hours or photos), change nothing and tell them where to do it: prices in "Menu & prices", hours in "Hours", photos in "Photos".`;
}
