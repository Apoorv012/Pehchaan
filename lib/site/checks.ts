import type { BusinessProfile } from "@/lib/profile/schema";
import { ensureContrast } from "./contrast";
import type { Cta, Section, SiteDoc } from "./schema";
import { listTokens, mapStrings, tokeniseDoc, tokeniseText, tokenValue, type FactFlag } from "./tokens";

/**
 * The final check before publishing. Code does everything it can decide for sure (contrast, fonts,
 * empty sections, buttons that can't work, placeholders that can't be filled); the AI pass in
 * consolidate.ts only rewrites wording, and everything it returns comes back through these checks.
 */

export type CheckKey = "tone" | "facts" | "placeholders" | "length" | "empty" | "buttons" | "contrast" | "fonts";
export type CheckItem = { key: CheckKey; status: "ok" | "fixed" | "warn"; count?: number; notes?: string[] };
export type ReviewReport = { checkedAt: string; usedAi: boolean; items: CheckItem[] };

/** Longest sensible length for each kind of text, by the last part of its path. Beyond this, layouts overflow. */
const LIMITS: Record<string, number> = {
  headline: 80,
  eyebrow: 50,
  subheadline: 220,
  heading: 60,
  title: 40,
  label: 28,
  tagline: 140,
  caption: 140,
  intro: 220,
  note: 200,
  text: 160,
  body: 700,
};
/** Highlights are a string array: "highlights[0]" etc. */
const limitFor = (path: string): number | undefined => {
  const last = path.split(".").at(-1) ?? "";
  if (last.startsWith("highlights[")) return 40;
  if (path.includes("descriptions.")) return 140;
  return LIMITS[last.replace(/\[\d+\]$/, "")];
};

/** Every piece of owner-facing copy in a doc, keyed "<sectionId>.<path>". Button actions are not copy. */
export function copyEntries(doc: SiteDoc): { key: string; text: string }[] {
  const out: { key: string; text: string }[] = [];
  for (const s of doc.sections) {
    mapStrings(s.content, (text, path) => {
      if (!path.endsWith(".action") && text.trim()) out.push({ key: `${s.id}.${path}`, text });
      return text;
    });
  }
  return out;
}

/** Put texts back into a doc by key. Unknown keys are ignored. */
export function applyCopy(doc: SiteDoc, texts: Map<string, string>): SiteDoc {
  return {
    ...doc,
    sections: doc.sections.map((s) => ({ ...s, content: mapStrings(s.content, (text, path) => texts.get(`${s.id}.${path}`) ?? text) }) as Section),
  };
}

export type CopyIssue = { key: string; issue: "too-long" | FactFlag["issue"]; detail: string };

/** What's wrong with the copy as it stands: things the AI pass is asked to fix. */
export function copyIssues(doc: SiteDoc, p: BusinessProfile, now = new Date()): CopyIssue[] {
  const issues: CopyIssue[] = [];
  for (const { key, text } of copyEntries(doc)) {
    const max = limitFor(key.slice(key.indexOf(".") + 1));
    const shown = text.replace(/\{\{[^}]*\}\}/g, "xxxxxxxx"); // a placeholder takes about this much room
    if (max && shown.length > max) issues.push({ key, issue: "too-long", detail: `${shown.length} characters, keep under ${max}` });
    for (const f of tokeniseText(text, p, key, now).flags) issues.push({ key, issue: f.issue, detail: f.match });
  }
  return issues;
}

/** Is a rewrite safe to use? Same rules the generator follows; anything doubtful keeps the original. */
export function acceptRewrite(before: string, after: string, key: string, p: BusinessProfile, now = new Date()): boolean {
  const text = after.trim();
  if (!text) return false;
  if (tokeniseText(text, p, key, now).flags.length > tokeniseText(before, p, key, now).flags.length) return false;
  if (listTokens(text).some((t) => tokenValue(t, p, now) === undefined)) return false;
  const max = limitFor(key.slice(key.indexOf(".") + 1));
  if (max && text.replace(/\{\{[^}]*\}\}/g, "xxxxxxxx").length > Math.max(max, before.length) * 1.1) return false;
  return true;
}

/** Remove placeholders that can't be filled (the profile lacks the fact, or the owner hid their name). */
function dropUnfillable(doc: SiteDoc, p: BusinessProfile, now: Date): { doc: SiteDoc; count: number } {
  let count = 0;
  const sections = doc.sections.map((s) => ({
    ...s,
    content: mapStrings(s.content, (text) =>
      text.replace(/\{\{[^}]*\}\}/g, (raw) => {
        const [t] = listTokens(raw);
        if (t && tokenValue(t, p, now) !== undefined) return raw;
        count++;
        return "";
      }).replace(/\s{2,}/g, " ").replace(/\s+([,.!?।])/g, "$1").trim(),
    ),
  })) as Section[];
  return { doc: { ...doc, sections }, count };
}

/** Sections that would show nothing real get hidden instead of shown empty. */
function hideEmpty(doc: SiteDoc, p: BusinessProfile): { doc: SiteDoc; hidden: string[] } {
  const hidden: string[] = [];
  const sections = doc.sections.filter((s) => {
    const empty =
      (s.type === "offerings" && p.offerings.length === 0) ||
      (s.type === "testimonials" && p.testimonials.length === 0) ||
      (s.type === "features" && s.content.items.length === 0) ||
      (s.type === "about" && !s.content.body.trim());
    if (empty) hidden.push(s.type);
    return !empty;
  });
  return { doc: { ...doc, sections }, hidden };
}

/** A button whose action can't work (WhatsApp with no number, directions with no address) is pointed somewhere that can. */
function fixButtons(doc: SiteDoc, p: BusinessProfile): { doc: SiteDoc; count: number } {
  let count = 0;
  const works = (a: Cta["action"]) =>
    a === "whatsapp" ? !!(p.whatsapp || p.phone) : a === "call" ? !!p.phone : a === "directions" ? !!p.address : p.offerings.length > 0;
  const fallback: Cta["action"] = p.phone ? "call" : p.offerings.length ? "offerings" : "directions";
  const fix = (c: Cta): Cta => {
    if (works(c.action)) return c;
    count++;
    return { ...c, action: fallback };
  };
  const sections = doc.sections.map((s) =>
    s.type === "hero" ? { ...s, content: { ...s.content, primaryCta: fix(s.content.primaryCta), secondaryCta: s.content.secondaryCta && fix(s.content.secondaryCta) } } : s,
  );
  return { doc: { ...doc, sections }, count };
}

/** At most a heading font and a body font, plus an accent only if it's really different. */
function fixFonts(doc: SiteDoc): { doc: SiteDoc; changed: boolean; count: number } {
  const f = doc.theme.fonts;
  const redundant = !!f.accent && (f.accent === f.heading || f.accent === f.body);
  const fonts = redundant ? { heading: f.heading, body: f.body } : f;
  const count = new Set([fonts.heading, fonts.body, fonts.accent].filter(Boolean)).size;
  return { doc: redundant ? { ...doc, theme: { ...doc.theme, fonts } } : doc, changed: redundant, count };
}

function fixContrast(doc: SiteDoc): { doc: SiteDoc; count: number } {
  const theme = ensureContrast(doc.theme);
  const count = (Object.keys(theme.palette) as (keyof typeof theme.palette)[]).filter((k) => theme.palette[k].toUpperCase() !== doc.theme.palette[k].toUpperCase()).length;
  return { doc: { ...doc, theme }, count };
}

/**
 * Everything code can fix by itself, in order, with a line for each in the owner's checklist.
 * `before` is what the copy looked like before the AI pass, so the facts line can say what was repaired.
 */
export function runChecks(
  doc: SiteDoc,
  p: BusinessProfile,
  opts: { now?: Date; before?: CopyIssue[]; tone?: CheckItem } = {},
): { doc: SiteDoc; items: CheckItem[] } {
  const now = opts.now ?? new Date();
  const items: CheckItem[] = [];
  if (opts.tone) items.push(opts.tone);

  // Facts: literal names/prices become placeholders; anything still unknown is reported.
  const tokenised = tokeniseDoc(doc, p, now);
  let d = tokenised.doc;
  const factFlags = tokenised.flags.filter((f) => f.issue === "unknown-number" || f.issue === "unknown-price" || f.issue === "unknown-phone");
  const factsBefore = (opts.before ?? []).filter((i) => i.issue === "unknown-number" || i.issue === "unknown-price" || i.issue === "unknown-phone").length;
  items.push(
    factFlags.length
      ? { key: "facts", status: "warn", count: factFlags.length, notes: factFlags.map((f) => f.match) }
      : { key: "facts", status: factsBefore ? "fixed" : "ok", count: factsBefore || undefined },
  );

  const dropped = dropUnfillable(d, p, now);
  d = dropped.doc;
  items.push({ key: "placeholders", status: dropped.count ? "fixed" : "ok", count: dropped.count || undefined });

  const long = copyIssues(d, p, now).filter((i) => i.issue === "too-long");
  const longBefore = (opts.before ?? []).filter((i) => i.issue === "too-long").length;
  items.push(long.length ? { key: "length", status: "warn", count: long.length } : { key: "length", status: longBefore ? "fixed" : "ok", count: longBefore || undefined });

  const empty = hideEmpty(d, p);
  d = empty.doc;
  items.push({ key: "empty", status: empty.hidden.length ? "fixed" : "ok", count: empty.hidden.length || undefined, notes: empty.hidden.length ? empty.hidden : undefined });

  const buttons = fixButtons(d, p);
  d = buttons.doc;
  items.push({ key: "buttons", status: buttons.count ? "fixed" : "ok", count: buttons.count || undefined });

  const contrast = fixContrast(d);
  d = contrast.doc;
  items.push({ key: "contrast", status: contrast.count ? "fixed" : "ok", count: contrast.count || undefined });

  const fonts = fixFonts(d);
  d = fonts.doc;
  items.push({ key: "fonts", status: fonts.changed ? "fixed" : "ok", count: fonts.count });

  return { doc: d, items };
}
