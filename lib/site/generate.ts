import "server-only";
import { z } from "zod";
import { generateJson, withFallback } from "@/lib/ai/gemini";
import type { BusinessProfile } from "@/lib/profile/schema";
import type { StyleBrief } from "@/lib/style/brief";
import { ensureContrast } from "./contrast";
import { fontsFor, keepPlannedColours, planVersions, type VersionPlan } from "./directions";
import { CTA_ACTIONS, SiteDocSchema, type Section, type SiteDoc, type Theme } from "./schema";
import { iconFor, sectionTypes, templateDoc } from "./template";
import { mapStrings, tokeniseText, unresolvedTokens } from "./tokens";

/**
 * Three versions of the site, generated in parallel. Per version, the model writes the copy and
 * refines the starting theme; code owns everything structural:
 * which sections exist, their layouts, allowed fonts, contrast, and the fact check.
 */

const ICONS = ["gift", "truck", "box", "star", "heart", "leaf", "clock", "pin", "phone", "whatsapp", "check", "sparkle"] as const;

function outputSchema(fonts: readonly [string, ...string[]]) {
  const cta = z.object({ label: z.string().describe("2-4 words"), action: z.enum(CTA_ACTIONS) });
  return z.object({
    themeName: z.string().describe("A 1-3 word evocative name for this look, in the site's language, e.g. 'Marigold', 'Clean slate', 'गेंदा'"),
    palette: z.object({
      bg: z.string(),
      surface: z.string().describe("Slightly different from bg, for alternate sections and cards"),
      text: z.string(),
      muted: z.string(),
      primary: z.string().describe("Main brand colour: buttons, highlights"),
      primaryText: z.string().describe("Text on primary buttons"),
      accent: z.string(),
    }),
    headingFont: z.enum(fonts),
    bodyFont: z.enum(fonts),
    radius: z.enum(["none", "soft", "round"]),
    buttonStyle: z.enum(["solid", "outline", "pill"]),
    spacing: z.enum(["compact", "comfortable", "airy"]),
    hero: z.object({ eyebrow: z.string().optional(), headline: z.string().describe("Max ~8 words"), subheadline: z.string().describe("1-2 sentences"), primaryCta: cta, secondaryCta: cta.optional() }),
    about: z.object({ heading: z.string(), body: z.string().describe("2-4 sentences"), highlights: z.array(z.string()).describe("Up to 3 two-to-four word points") }),
    offerings: z.object({ heading: z.string(), intro: z.string().optional(), descriptions: z.array(z.object({ id: z.string(), text: z.string().describe("One short line") })) }).optional(),
    features: z.object({ heading: z.string(), items: z.array(z.object({ title: z.string(), text: z.string(), icon: z.enum(ICONS) })).describe("3-4 items") }).optional(),
    gallery: z.object({ heading: z.string(), caption: z.string().optional() }).optional(),
    testimonials: z.object({ heading: z.string() }).optional(),
    visit: z.object({ heading: z.string(), note: z.string().optional() }),
    footer: z.object({ tagline: z.string() }),
  });
}
type GenOutput = z.infer<ReturnType<typeof outputSchema>>;

export const LANG_NAME = { en: "English (simple Indian English; Hindi words like mithai or shaadi are fine)", hi: "Hindi in Devanagari script (common English words like WhatsApp, delivery are fine)" };

export function factsFor(p: BusinessProfile): string {
  const lines = [
    `Name: ${p.name ?? "?"} → write {{name}}`,
    p.category || p.categoryKey ? `Kind of business: ${p.category ?? p.categoryKey}` : "",
    p.city ? `City: ${p.city} → write {{city}}` : "",
    p.since ? `Started in: ${p.since} → write {{since}}; years running → write {{yearsRunning}}` : p.yearsRunning ? `Years running: ${p.yearsRunning} → write {{yearsRunning}}` : "",
    p.ownerName && p.showOwnerName !== false ? `Owner: ${p.ownerName} → write {{ownerName}}` : "Owner name: do not mention",
    p.customers ? `Customers (owner's words): ${p.customers}` : "",
    p.differentiator ? `Why people choose them (owner's words): ${p.differentiator}` : "",
    p.services.length ? `Extra services: ${p.services.join(", ")}` : "",
    p.story ? `Their story (owner's words): ${p.story}` : "",
    p.toneWords.length ? `How the site should talk: ${p.toneWords.join(", ")}` : "",
    p.offerings.length ? `What they sell (id: name, price):\n${p.offerings.map((o) => `  ${o.id}: ${o.name}${o.price ? `, ${o.price}` : ""}${o.featured ? " (bestseller)" : ""}${o.note ? ` (${o.note})` : ""}`).join("\n")}\n  → write {{offering:<id>}} for a name, {{price:<id>}} for a price` : "",
    p.testimonials.length ? `They have ${p.testimonials.length} customer quote(s); the site shows them itself.` : "",
    p.phone ? "Phone/WhatsApp: shown by the site itself. Never write a phone number." : "",
  ];
  return lines.filter(Boolean).join("\n");
}

const KIND_BRIEF: Record<VersionPlan["kind"], string> = {
  closest: "Stay closest to what the owner liked: their colours, their mood.",
  axis: "The owner liked two different things; this version follows the other one, so it should feel clearly different from a plain take.",
  calmer: "Quieter and simpler: lots of space, colour used sparingly, gentle confident copy, short headlines.",
  bolder: "Noticeably bolder than the other versions: strong saturated brand colour, a big confident headline, energetic copy (still honest).",
};

function prompt(p: BusinessProfile, plan: VersionPlan, brief: StyleBrief | undefined, types: string[], fonts: readonly string[]): string {
  const t = plan.traits;
  return `Write version ${plan.index + 1} of 3 of a one-page website for this small Indian business.

BUSINESS FACTS
${factsFor(p)}

THIS VERSION'S DIRECTION: ${plan.label.en}
${KIND_BRIEF[plan.kind]}
Style traits: ${t.lightOrDark} background, ${t.headingMood} headings, ${t.shapes} corners, ${t.density} spacing, ${t.ornament} ornament, ${t.colourMood} colours${t.vibeWords.length ? `, feeling: ${t.vibeWords.join(", ")}` : ""}.
${brief?.description ? `The owner described the look they want: "${brief.description}"` : ""}
${t.palette.length ? `Colours the owner liked: ${t.palette.join(", ")}` : ""}
Starting theme: ${JSON.stringify(plan.theme)}
Keep its primary and accent colour families and its background lightness: the 3 versions were planned to differ there. You may adjust shades for readability.
Allowed fonts: ${fonts.join(", ")}.

SECTIONS TO WRITE: ${types.join(", ")} (skip any other optional section).
${p.offerings.length ? `offerings.descriptions: one short line per item, describing it (taste, how it's made, when people buy it). Don't repeat its name or price; the site shows those next to it. One entry per item id that deserves a line (${p.offerings.map((o) => o.id).join(", ")}).` : ""}

RULES
- Language: ${LANG_NAME[p.siteLanguage ?? p.language]}.
- Write like a good local copywriter: warm, specific to this business, short sentences. No clichés like "Welcome to our website" or "one-stop shop".
- Only use facts listed above. Never invent prices, years, awards, numbers of customers, phone numbers, family members or claims.
- Facts go in as placeholders exactly as shown ({{name}}, {{city}}, {{since}}, {{yearsRunning}}, {{offering:o1}}, {{price:o1}}). Never write a price, year or phone number as digits. {{yearsRunning}} means only how many years the business has run, always followed by "years"; any other count the owner gave (e.g. "3 shops") is written as the owner said it, never as a placeholder.
- Buttons: the main button should usually be WhatsApp ("whatsapp"); others may call, show directions or scroll to the offerings.
- Colours: #RRGGBB. Text must be clearly readable on bg and surface.`;
}

/** Remove sentences that state facts nobody gave us; returns "" if nothing is left. */
function scrub(text: string, p: BusinessProfile): string {
  const tok = tokeniseText(text, p);
  if (!tok.flags.length) return tok.text;
  const bad = new Set(tok.flags.map((f) => f.match));
  const kept = tok.text
    .split(/(?<=[.!?।])\s+/)
    .filter((s) => ![...bad].some((m) => s.includes(m)));
  const out = kept.join(" ").trim();
  return out && unresolvedTokens(out, p).length === 0 ? out : "";
}

function getPath(obj: unknown, path: string): unknown {
  return path
    .replace(/\[(\d+)\]/g, ".$1")
    .split(".")
    .filter(Boolean)
    .reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);
}

/** Model output → SiteDoc, with code-owned structure and template fallbacks for rejected copy. */
export function toSiteDoc(out: GenOutput, p: BusinessProfile, plan: VersionPlan): SiteDoc {
  const fallback = templateDoc(p, plan);
  const fonts = fontsFor(p.siteLanguage ?? p.language);
  const theme: Theme = ensureContrast({
    name: out.themeName.trim().slice(0, 30) || plan.theme.name,
    palette: keepPlannedColours(plan.theme.palette, out.palette),
    fonts: { heading: fonts.includes(out.headingFont as never) ? (out.headingFont as Theme["fonts"]["heading"]) : plan.theme.fonts.heading, body: fonts.includes(out.bodyFont as never) ? (out.bodyFont as Theme["fonts"]["body"]) : plan.theme.fonts.body },
    radius: out.radius,
    buttonStyle: out.buttonStyle,
    spacing: out.spacing,
  });
  const ids = new Set(p.offerings.map((o) => o.id));

  const sections: Section[] = fallback.sections.map((fb) => {
    const raw = (out as Record<string, unknown>)[fb.type] as Record<string, unknown> | undefined;
    if (!raw) return fb;
    let content: Record<string, unknown> = { ...raw };
    if (fb.type === "offerings")
      content.descriptions = Object.fromEntries(
        ((raw.descriptions as { id: string; text: string }[]) ?? [])
          .filter((d) => ids.has(d.id))
          // The site already shows name and price; drop them if the model repeated them.
          .map((d) => [d.id, d.text.replace(/\{\{(?:offering|price):\w+\}\}\s*(?:at\s*)?[-–:]?\s*/gi, "").replace(/[★☆]\s*\w*/g, "").trim()])
          .filter(([, t]) => t.length > 2),
      );
    if (fb.type === "features") content.items = ((raw.items as { title: string; text: string; icon?: string }[]) ?? []).slice(0, 6).map((i) => ({ ...i, icon: i.icon ?? iconFor(i.title) }));
    if (fb.type === "about") content.highlights = ((raw.highlights as string[]) ?? []).slice(0, 3);
    content = mapStrings(content, (s, path) => {
      const clean = scrub(s, p);
      if (clean) return clean;
      const alt = getPath(fb.content, path);
      return typeof alt === "string" ? alt : "";
    });
    if (fb.type === "features" && !(content.items as unknown[]).length) return fb;
    const candidate = { ...fb, content } as Section;
    return SiteDocSchema.shape.sections.element.safeParse(candidate).success ? candidate : fb;
  });
  return { direction: plan.label.en, theme, sections };
}

export type GeneratedVersion = { doc: SiteDoc; usedAi: boolean; label: VersionPlan["label"]; kind: VersionPlan["kind"] };

export async function generateVersion(p: BusinessProfile, plan: VersionPlan, brief?: StyleBrief): Promise<GeneratedVersion> {
  const fonts = fontsFor(p.siteLanguage ?? p.language) as unknown as readonly [string, ...string[]];
  const types = sectionTypes(p);
  const r = await withFallback(
    `site version ${plan.index + 1}`,
    async () => {
      const out = await generateJson({
        schema: outputSchema(fonts),
        system: "You are the lead designer and copywriter at a small studio that makes websites for local Indian shops.",
        prompt: prompt(p, plan, brief, types, fonts),
        timeoutMs: 45_000,
        temperature: 0.8,
      });
      return toSiteDoc(out, p, plan);
    },
    () => templateDoc(p, plan),
  );
  return { doc: r.value, usedAi: r.usedAi, label: plan.label, kind: plan.kind };
}

export async function generateVersions(p: BusinessProfile, brief: StyleBrief | undefined, seed: string): Promise<GeneratedVersion[]> {
  const plans = planVersions(brief, p, seed);
  return Promise.all(plans.map((plan) => generateVersion(p, plan, brief)));
}
