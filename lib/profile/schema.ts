import { z } from "zod";

/**
 * The business profile is the single source of truth. The interview fills it,
 * the site generator reads only from it, and the co-pilot edits it.
 * Every fact on the website must trace back to a field here.
 */

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Day = (typeof DAYS)[number];

export const OfferingSchema = z.object({
  id: z.string(),
  name: z.string(),
  price: z.string().optional(), // kept as text: "₹450/kg", "from ₹200", "on request"
  note: z.string().optional(),
  aiNote: z.boolean().optional(), // the note was written by the AI (owner can edit or clear it)
  photo: z.string().optional(), // /api/photo/<id>
  featured: z.boolean().optional(),
});
export type Offering = z.infer<typeof OfferingSchema>;

export const DayHoursSchema = z.object({
  open: z.string().optional(), // "09:00"
  close: z.string().optional(), // "21:00"
  closed: z.boolean().default(false),
});
export type DayHours = z.infer<typeof DayHoursSchema>;

export const HoursSchema = z.object({
  mon: DayHoursSchema,
  tue: DayHoursSchema,
  wed: DayHoursSchema,
  thu: DayHoursSchema,
  fri: DayHoursSchema,
  sat: DayHoursSchema,
  sun: DayHoursSchema,
});
export type Hours = z.infer<typeof HoursSchema>;

export const InspirationSchema = z.object({
  kind: z.enum(["image", "link"]),
  url: z.string(),
  styleHints: z
    .object({
      palette: z.array(z.string()).optional(),
      mood: z.array(z.string()).optional(),
      density: z.enum(["airy", "balanced", "dense"]).optional(),
      notes: z.string().optional(),
    })
    .optional(),
});
export type Inspiration = z.infer<typeof InspirationSchema>;

export const CATEGORY_KEYS = [
  "sweets_bakery",
  "restaurant",
  "salon",
  "clothing",
  "kirana",
  "clinic",
  "services",
  "coaching",
  "other",
] as const;
export type CategoryKey = (typeof CATEGORY_KEYS)[number];

export const BusinessProfileSchema = z.object({
  name: z.string().optional(),
  ownerName: z.string().optional(),
  showOwnerName: z.boolean().default(true), // owner may keep their name off the website
  categoryKey: z.enum(CATEGORY_KEYS).optional(), // the chip they tapped
  category: z.string().optional(), // their own words: "sweet shop", "ladies tailor"
  tagline: z.string().optional(), // owner's own words, if they gave any
  story: z.string().optional(), // how it started, family, years running
  since: z.number().int().min(1800).max(2100).optional(), // year started; years running is derived
  yearsRunning: z.number().optional(), // only if they gave a count but no year
  offerings: z.array(OfferingSchema).default([]),
  hours: HoursSchema.optional(),
  address: z.string().optional(),
  landmark: z.string().optional(),
  city: z.string().optional(),
  phone: z.string().optional(),
  whatsapp: z.string().optional(),
  customers: z.string().optional(), // who comes and why
  differentiator: z.string().optional(), // why people choose them
  services: z.array(z.string()).default([]), // "home delivery", "bulk orders"
  toneWords: z.array(z.string()).default([]), // "warm", "traditional"
  testimonials: z
    .array(z.object({ quote: z.string(), author: z.string().optional() }))
    .default([]),
  photos: z.array(z.string()).default([]),
  inspiration: z.array(InspirationSchema).default([]),
  language: z.enum(["en", "hi"]).default("en"), // the app's language for this owner
  siteLanguage: z.enum(["en", "hi"]).optional(), // the website's language; defaults to `language`
});
export type BusinessProfile = z.infer<typeof BusinessProfileSchema>;

/** Slots the interview must cover before it can finish. Code decides completeness, not the model. */
export const REQUIRED_SLOTS = [
  "name",
  "category",
  "offerings",
  "hours",
  "address",
  "phone",
  "customers",
  "differentiator",
] as const;

/** Nice-to-have slots the interviewer asks about if turns remain. */
export const OPTIONAL_SLOTS = ["story", "services", "toneWords", "testimonials", "landmark"] as const;

export type Slot = (typeof REQUIRED_SLOTS)[number] | (typeof OPTIONAL_SLOTS)[number];

export function isSlotFilled(p: BusinessProfile, slot: Slot): boolean {
  const v = (p as Record<string, unknown>)[slot];
  if (v === undefined || v === null) return false;
  if (typeof v === "string") return v.trim().length > 0;
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

export function missingRequired(p: BusinessProfile): Slot[] {
  return REQUIRED_SLOTS.filter((s) => !isSlotFilled(p, s));
}

/** Years in business, derived from `since` so it stays right every new year. */
export function yearsInBusiness(p: BusinessProfile, now: Date = new Date()): number | undefined {
  if (p.since) return Math.max(0, now.getFullYear() - p.since);
  return p.yearsRunning;
}

export function emptyProfile(language: "en" | "hi" = "en"): BusinessProfile {
  return BusinessProfileSchema.parse({ language });
}

/** Drop undefined/null/blank-string fields, so an extraction that "doesn't know" never erases a fact. */
function definedOnly<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined && v !== null && !(typeof v === "string" && v.trim() === "")),
  ) as Partial<T>;
}

function newOfferingId(taken: Set<string>): string {
  let i = taken.size + 1;
  while (taken.has(`o${i}`)) i++;
  return `o${i}`;
}

/**
 * Merge a partial extraction into the profile without mutating either.
 * Offerings merge by name (case-insensitive) and keep their ids; new ones get an id.
 * Blank values are ignored rather than treated as "erase".
 */
export function mergeProfile(base: BusinessProfile, patch: Partial<BusinessProfile>): BusinessProfile {
  const out: BusinessProfile = { ...base };
  for (const [k, v] of Object.entries(definedOnly(patch))) {
    if (k === "offerings" && Array.isArray(v)) {
      const byName = new Map(out.offerings.map((o) => [o.name.toLowerCase(), o]));
      const taken = new Set(out.offerings.map((o) => o.id));
      for (const raw of v as Offering[]) {
        if (!raw?.name?.trim()) continue;
        const o = definedOnly(raw);
        const key = raw.name.trim().toLowerCase();
        const prev = byName.get(key);
        let id = prev?.id ?? o.id;
        if (!id || (!prev && taken.has(id))) id = newOfferingId(taken);
        taken.add(id);
        byName.set(key, { ...prev, ...o, name: prev?.name ?? raw.name.trim(), id });
      }
      out.offerings = [...byName.values()];
    } else if (Array.isArray(v) && Array.isArray((out as Record<string, unknown>)[k])) {
      const prev = (out as Record<string, unknown>)[k] as unknown[];
      const merged = [...prev];
      for (const item of v) {
        if (!merged.some((m) => JSON.stringify(m) === JSON.stringify(item))) merged.push(item);
      }
      (out as Record<string, unknown>)[k] = merged;
    } else if (k === "hours" && typeof v === "object") {
      out.hours = { ...(out.hours ?? defaultHours()), ...(v as Hours) };
    } else {
      (out as Record<string, unknown>)[k] = v;
    }
  }
  return out;
}

export function defaultHours(): Hours {
  const d = { open: "10:00", close: "20:00", closed: false };
  return { mon: d, tue: d, wed: d, thu: d, fri: d, sat: d, sun: { closed: true } };
}
