import { z } from "zod";
import { PHOTO_URL } from "@/lib/photos";
import type { Offering } from "@/lib/profile/schema";

/**
 * What the owner sells, as extracted from a photo, a link or their own words, before they confirm it.
 * Prices stay as display text ("₹1,100/kg", "from ₹450", "on request"): menus are messy,
 * and the site shows exactly what the owner approved.
 */

export const MenuItemSchema = z.object({
  name: z.string().trim().min(1).max(80),
  price: z.string().trim().max(40).optional(),
  note: z.string().trim().max(160).optional(),
  aiNote: z.boolean().optional(),
  photo: z.string().regex(PHOTO_URL).optional(),
  featured: z.boolean().optional(),
});
export type MenuItem = z.infer<typeof MenuItemSchema>;

/** What the model returns for any source. Unit and category help it write clean prices. */
export const ExtractedMenuSchema = z.object({
  items: z
    .array(
      z.object({
        name: z.string().describe("Item name as written, cleaned up (no prices in it)"),
        price: z.number().optional().describe("Price in rupees, digits only, if shown"),
        priceText: z.string().optional().describe("Only for prices that aren't one number: 'from 450', 'on request', '200-300'"),
        unit: z.string().optional().describe("kg, piece, plate, 250 g, dozen, hour… if shown"),
        note: z.string().optional().describe("Short description, only if the source has one"),
      }),
    ),
});
export type ExtractedMenu = z.infer<typeof ExtractedMenuSchema>;

const UNIT_ALIASES: [RegExp, string][] = [
  [/^(kg|kilo|kilogram|किलो)s?$/i, "kg"],
  [/^(pc|pcs|piece|pieces|nag|पीस)$/i, "piece"],
  [/^(plate|plates|प्लेट)$/i, "plate"],
  [/^(dozen|darjan|दर्जन)$/i, "dozen"],
  [/^(ltr|litre|liter|l|लीटर)$/i, "litre"],
];

export function normaliseUnit(unit?: string): string | undefined {
  const u = unit
    ?.trim()
    .replace(/^(per|\/|प्रति)\s*/i, "")
    .replace(/^1\s*(?=\p{L})/u, ""); // "1 pc" → "pc"
  if (!u) return undefined;
  for (const [re, out] of UNIT_ALIASES) if (re.test(u)) return out;
  return u.toLowerCase();
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** 1100 + "kg" → "₹1,100/kg". Free-text prices get ₹ added to their numbers. */
export function formatPrice(price?: number, unit?: string, priceText?: string): string | undefined {
  const u = normaliseUnit(unit);
  if (price !== undefined && Number.isFinite(price) && price > 0) return u ? `${inr(price)}/${u}` : inr(price);
  let t = priceText?.trim();
  if (!t) return undefined;
  // Spoken/Hinglish shapes → one consistent style: "3500 se shuru" → "from 3500", "100 se 200" → "100–200"
  if (/\b(?:se\s+shuru|se\s+upar|onwards?)\b|से\s+शुरू/i.test(t)) t = `from ${t.replace(/\s*(?:\b(?:se\s+shuru|se\s+upar|onwards?)\b|से\s+शुरू)\s*/gi, " ").trim()}`;
  t = t.replace(/(\d)\s*(?:se|से|to|-)\s*(₹?\s*\d)/gi, "$1–$2");
  const withRupee = /₹/.test(t) ? t : t.replace(/(?:rs\.?|inr|रु\.?|रुपये|rupees?)\s*/gi, "").replace(/\d[\d,]*/g, (m) => inr(Number(m.replace(/,/g, ""))));
  return u && !withRupee.includes("/") ? `${withRupee}/${u}` : withRupee;
}

const tidyName = (s: string) =>
  s
    .replace(/\s+/g, " ")
    .replace(/^[-•*·\d.)\s]+/, "")
    .trim()
    .replace(/^\p{Ll}/u, (c) => c.toUpperCase());

/** Model output → editable items: clean names, ₹ prices, no duplicates. */
export function fromExtracted(menu: ExtractedMenu): MenuItem[] {
  return dedupe(
    menu.items
      .slice(0, 80)
      .map((i) => ({ name: tidyName(i.name), price: formatPrice(i.price, i.unit, i.priceText), note: i.note?.trim() || undefined }))
      .filter((i) => i.name.length > 0 && i.name.length <= 80),
  );
}

/** Same name (any case/spacing) = same item; later sources fill gaps but don't overwrite. */
export function dedupe(items: MenuItem[]): MenuItem[] {
  const byKey = new Map<string, MenuItem>();
  for (const it of items) {
    const key = it.name.toLowerCase().replace(/\s+/g, " ").trim();
    const prev = byKey.get(key);
    byKey.set(key, prev ? { ...it, ...Object.fromEntries(Object.entries(prev).filter(([, v]) => v !== undefined && v !== "")) } : it);
  }
  return [...byKey.values()];
}

/** Add newly found items to the list the owner is editing, without duplicating or overwriting their edits. */
export const mergeItems = (current: MenuItem[], found: MenuItem[]) => dedupe([...current, ...found]);

const DEVANAGARI_DIGITS = /[०-९]/g;
const ascii = (s: string) => s.replace(DEVANAGARI_DIGITS, (d) => String(d.charCodeAt(0) - 0x0966));

/**
 * No-AI fallback for "say or type it": "kaju katli 1100 rupees kilo, ghevar 650, rasmalai 40 piece".
 * Splits on commas/new lines/"aur", takes the first number as the price and what follows as the unit.
 */
export function parseMenuText(text: string): MenuItem[] {
  const parts = ascii(text)
    .split(/[,;\n]|\s+(?:aur|and|और|tatha)\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);
  const items: MenuItem[] = [];
  for (const raw of parts) {
    // "3500 se shuru" / "from 3500" / "3500 onwards" → "from ₹3,500"
    const from = /\b(?:se\s+shuru|से\s+शुरू|onwards?|se\s+upar|starting|from)\b/i.test(raw);
    const part = raw.replace(/\b(?:se\s+shuru|से\s+शुरू|onwards?|se\s+upar|starting(?:\s+at)?|from|only|sirf|सिर्फ़?)\b/gi, " ").replace(/\s+/g, " ").trim();
    // "100 se 200" / "100-200" / "100 to 200" → "₹100–₹200"
    const range = part.match(/^(.*?)\s*(?:₹|rs\.?)?\s*(\d[\d,]*)\s*(?:se|से|to|-|–)\s*(?:₹|rs\.?)?\s*(\d[\d,]*)\s*(.*)$/iu);
    const single = part.match(/^(.*?)(?:[-:=]\s*)?(?:₹|rs\.?|inr)?\s*(\d[\d,]*)\s*(.*)$/iu);
    const m = range ?? single;
    const name = m ? tidyName(m[1]) : "";
    if (!m || !name) {
      if (!/\d/.test(part) && part) items.push({ name: tidyName(part) });
      continue;
    }
    const tail = (range ? m[4] : m[3]).replace(/^(?:₹|rs\.?|rupees?|rupay[ae]?|rupye|रुपये|रुपए|रु\.?)\s*/i, "").replace(/^(?:(?:per|ka|ki|ke|का|की|के|प्रति)\s+|\/\s*)/i, "").trim();
    const unit = /^[\p{L}]+(?:\s?g)?$/u.test(tail) ? tail : undefined;
    const n = (v: string) => Number(v.replace(/,/g, ""));
    const price = range
      ? formatPrice(undefined, unit, `${n(range[2])}–${n(range[3])}`)
      : from
        ? formatPrice(undefined, unit, `from ${n(m[2])}`)
        : formatPrice(n(m[2]), unit);
    items.push({ name, price });
  }
  return dedupe(items);
}

/**
 * The confirmed list → profile offerings. The list the owner confirmed is the whole truth
 * (deleted items go), but an item that keeps its name keeps its id, so site copy that refers to
 * {{offering:o1}} or {{price:o1}} still points at it.
 */
export function itemsToOfferings(items: MenuItem[], existing: Offering[]): Offering[] {
  const byName = new Map(existing.map((o) => [o.name.toLowerCase().trim(), o]));
  const taken = new Set(existing.map((o) => o.id));
  let n = 1;
  const nextId = () => {
    while (taken.has(`o${n}`)) n++;
    taken.add(`o${n}`);
    return `o${n}`;
  };
  return dedupe(items).map((it) => {
    const prev = byName.get(it.name.toLowerCase().trim());
    const o: Offering = { id: prev?.id ?? nextId(), name: it.name };
    if (it.price) o.price = it.price;
    if (it.note) o.note = it.note;
    if (it.note && it.aiNote) o.aiNote = true;
    if (it.photo) o.photo = it.photo;
    if (it.featured) o.featured = true;
    return o;
  });
}

export const offeringsToItems = (offerings: Offering[]): MenuItem[] => offerings.map(({ name, price, note, aiNote, photo, featured }) => ({ name, price, note, aiNote, photo, featured }));
