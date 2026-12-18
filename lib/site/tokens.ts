import { yearsInBusiness, type BusinessProfile } from "@/lib/profile/schema";
import type { Section, SiteDoc } from "./schema";

/**
 * Placeholders in AI-written copy. Facts are never written literally into a SiteDoc;
 * copy says "Since {{since}}" and the value comes from the profile at render time.
 * So when the owner (or the co-pilot) edits the profile, every sentence that mentions it updates.
 *
 * Grammar: {{key}} or {{key:arg}}
 *   {{name}} {{ownerName}} {{city}} {{phone}} {{since}} {{yearsRunning}}
 *   {{offering:<id>}}  offering name      {{price:<id>}}  offering price
 */

export const TOKEN_RE = /\{\{\s*([a-zA-Z]+)(?::([\w-]+))?\s*\}\}/g;
export const SIMPLE_TOKENS = ["name", "ownerName", "city", "phone", "since", "yearsRunning"] as const;
export const ARG_TOKENS = ["offering", "price"] as const;

export type TokenRef = { raw: string; key: string; arg?: string };

export function listTokens(text: string): TokenRef[] {
  return [...text.matchAll(TOKEN_RE)].map((m) => ({ raw: m[0], key: m[1], arg: m[2] }));
}

/** Value for one token, or undefined if the profile doesn't have it (or the owner hid it). */
export function tokenValue(ref: Pick<TokenRef, "key" | "arg">, p: BusinessProfile, now: Date = new Date()): string | undefined {
  switch (ref.key) {
    case "name":
      return p.name || undefined;
    case "ownerName":
      return p.showOwnerName === false ? undefined : p.ownerName || undefined;
    case "city":
      return p.city || undefined;
    case "phone":
      return p.phone || undefined;
    case "since":
      return p.since ? String(p.since) : undefined;
    case "yearsRunning": {
      const y = yearsInBusiness(p, now);
      return y === undefined ? undefined : String(y);
    }
    case "offering":
      return p.offerings.find((o) => o.id === ref.arg)?.name;
    case "price":
      return p.offerings.find((o) => o.id === ref.arg)?.price;
    default:
      return undefined;
  }
}

/** Fill placeholders. Unknown or missing ones become empty strings (the review step catches them first). */
export function resolveText(text: string, p: BusinessProfile, now?: Date): string {
  if (!text.includes("{{")) return text;
  return repairYearsToken(text, p)
    .replace(TOKEN_RE, (_, key: string, arg?: string) => tokenValue({ key, arg }, p, now) ?? "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function unresolvedTokens(text: string, p: BusinessProfile, now?: Date): string[] {
  return listTokens(text)
    .filter((t) => tokenValue(t, p, now) === undefined)
    .map((t) => t.raw);
}

/** Apply fn to every string inside a value (objects, arrays, records). */
export function mapStrings<T>(value: T, fn: (s: string, path: string) => string, path = ""): T {
  if (typeof value === "string") return fn(value, path) as T;
  if (Array.isArray(value)) return value.map((v, i) => mapStrings(v, fn, `${path}[${i}]`)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mapStrings(v, fn, path ? `${path}.${k}` : k)])) as T;
  }
  return value;
}

/** Only section *content* holds copy. ids, types, layouts and theme are never touched. */
export function resolveSection<S extends Section>(s: S, p: BusinessProfile, now?: Date): S {
  return { ...s, content: mapStrings(s.content, (t) => resolveText(t, p, now)) };
}

export function resolveDoc(doc: SiteDoc, p: BusinessProfile, now?: Date): SiteDoc {
  return { ...doc, sections: doc.sections.map((s) => resolveSection(s, p, now)) };
}

// ---------------------------------------------------------------------------
// Fact check: turn literal facts into placeholders, flag numbers nobody gave us.
// ---------------------------------------------------------------------------

export type FactFlag = { path: string; text: string; match: string; issue: "unknown-price" | "unknown-phone" | "unknown-number" | "hidden-owner" | "unknown-token" };

/** A rupee amount: "₹450", "Rs. 1,100", "INR 90". Needs a digit, and "rs" must start a word (not "colours,"). */
const PRICE_RE = /(?:₹|(?<![\p{L}])(?:rs\.?|inr))\s?\d[\d,]*/giu;
const PHONE_RE = /\+?\d[\d\s-]{8,}\d/g;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const digitsOf = (s: string) => s.replace(/\D/g, "");
// Word boundaries that also work for Devanagari (\b doesn't).
const bounded = (s: string, flags = "giu") => new RegExp(`(?<![\\p{L}\\p{N}])${esc(s)}(?![\\p{L}\\p{N}])`, flags);
// A one-word item name ("Oil", "Chai") is often also an everyday word: only match it written as on the menu.
const itemName = (name: string) => bounded(name, /\s/.test(name.trim()) ? "giu" : "gu");

/** Numbers the owner said themselves in free text (e.g. "delivery within 5 km") are allowed to appear literally. */
function ownerNumbers(p: BusinessProfile): Set<string> {
  const free = [p.story, p.customers, p.differentiator, p.tagline, ...p.services, ...p.offerings.map((o) => o.note), ...p.testimonials.map((t) => t.quote)]
    .filter(Boolean)
    .join(" ");
  return new Set(free.match(/\d+/g) ?? []);
}

/** Literal → token rules, most specific first. */
function rules(p: BusinessProfile, now: Date): { find: RegExp; token: string }[] {
  const out: { find: RegExp; token: string }[] = [];
  for (const o of p.offerings) if (o.price) out.push({ find: bounded(o.price), token: `{{price:${o.id}}}` });
  if (p.name) out.push({ find: bounded(p.name), token: "{{name}}" });
  if (p.ownerName && p.showOwnerName !== false) out.push({ find: bounded(p.ownerName), token: "{{ownerName}}" });
  for (const o of [...p.offerings].sort((a, b) => b.name.length - a.name.length)) out.push({ find: itemName(o.name), token: `{{offering:${o.id}}}` });
  if (p.city) out.push({ find: bounded(p.city), token: "{{city}}" });
  if (p.since) out.push({ find: bounded(String(p.since)), token: "{{since}}" });
  const years = yearsInBusiness(p, now);
  if (years !== undefined) out.push({ find: new RegExp(`(?<![\\p{N}])${years}(?=\\+?\\s*(?:years?|yrs?|saal|साल|वर्ष))`, "giu"), token: "{{yearsRunning}}" });
  return out;
}

/** Run fn on the parts of text that are not already placeholders. */
function outsideTokens(text: string, fn: (s: string) => string): string {
  const parts = text.split(/(\{\{[^}]*\}\})/g);
  return parts.map((part) => (part.startsWith("{{") ? part : fn(part))).join("");
}

const YEAR_WORD = /^(?:years?|yrs?|saal|साल|वर्ष)$/iu;

/** The owner's own count for a noun, from what they told us: "now i have 3 shops" → "3" for "shops". */
function ownerCount(p: BusinessProfile, noun: string): string | undefined {
  const stem = noun.toLowerCase().replace(/(?:es|s)$/u, "");
  if (stem.length < 3) return undefined;
  const free = [p.story, p.customers, p.differentiator, p.tagline, ...p.services].filter(Boolean).join(" ");
  return new RegExp(`(\\d+)\\s+${esc(stem)}`, "iu").exec(free)?.[1];
}

/**
 * Models sometimes park any number on {{yearsRunning}} ("across our {{yearsRunning}} shops" became "16 shops").
 * It only means years in business, so when it isn't followed by a years word, put back the owner's own
 * count for that noun, or drop the number.
 */
export function repairYearsToken(text: string, p: BusinessProfile): string {
  return text.replace(/\{\{yearsRunning\}\}(\+?\s*)(\p{L}+)?/gu, (m, gap: string, word?: string) => {
    if (!word || YEAR_WORD.test(word)) return m;
    const n = ownerCount(p, word);
    return n ? `${n}${gap || " "}${word}` : word;
  });
}

export function tokeniseText(text: string, p: BusinessProfile, path = "", now: Date = new Date()): { text: string; flags: FactFlag[] } {
  let out = repairYearsToken(text, p);
  for (const r of rules(p, now)) out = outsideTokens(out, (s) => s.replace(r.find, r.token));

  // Phone numbers: ours become {{phone}}, anyone else's is flagged.
  const flags: FactFlag[] = [];
  const ours = digitsOf(p.phone ?? "");
  out = outsideTokens(out, (s) =>
    s.replace(PHONE_RE, (m) => {
      const d = digitsOf(m);
      if (ours && (d === ours || ours.endsWith(d) || d.endsWith(ours.slice(-10)))) return "{{phone}}";
      flags.push({ path, text, match: m, issue: "unknown-phone" });
      return m;
    }),
  );

  const allowed = ownerNumbers(p);
  outsideTokens(out, (s) => {
    for (const m of s.matchAll(PRICE_RE)) flags.push({ path, text, match: m[0], issue: "unknown-price" });
    const withoutPrices = s.replace(PRICE_RE, "").replace(PHONE_RE, ""); // already flagged above
    for (const m of withoutPrices.matchAll(/\d+/g)) if (!allowed.has(m[0])) flags.push({ path, text, match: m[0], issue: "unknown-number" });
    return s;
  });

  for (const t of listTokens(out)) {
    if (t.key === "ownerName" && p.showOwnerName === false) flags.push({ path, text, match: t.raw, issue: "hidden-owner" });
    else if (tokenValue(t, p, now) === undefined) flags.push({ path, text, match: t.raw, issue: "unknown-token" });
  }
  return { text: out, flags };
}

/** Tokenise every piece of copy in a SiteDoc. Returns the cleaned doc plus anything still suspicious. */
export function tokeniseDoc(doc: SiteDoc, p: BusinessProfile, now: Date = new Date()): { doc: SiteDoc; flags: FactFlag[] } {
  const flags: FactFlag[] = [];
  const sections = doc.sections.map((s) => ({
    ...s,
    content: mapStrings(s.content, (t, path) => {
      const r = tokeniseText(t, p, `${s.id}.${path}`, now);
      flags.push(...r.flags);
      return r.text;
    }),
  })) as Section[];
  return { doc: { ...doc, sections }, flags };
}
