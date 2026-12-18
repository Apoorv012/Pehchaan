import { z } from "zod";
import { DAYS, type BusinessProfile, type Day, type Hours } from "@/lib/profile/schema";
import type { SectionType, SiteDoc } from "@/lib/site/schema";

/**
 * What the co-pilot can do. Each action is typed (the model only picks one and fills its fields; code
 * checks them), and each one comes with:
 *   - describe(): the sentence the owner confirms ("Change Kaju Katli from ₹1,100/kg to ₹1,200/kg?")
 *   - script():   the clicks and typing to do it in the real dashboard, played visibly
 *   - apply():    the same change as a pure function, used if the UI can't be driven, and by the tests
 */

export const TABS = ["home", "details", "menu", "photos", "hours", "website"] as const;
export type Tab = (typeof TABS)[number];

export const DETAIL_FIELDS = ["ownerName", "phone", "whatsapp", "address", "city", "landmark"] as const;
export type DetailField = (typeof DETAIL_FIELDS)[number];

export const TOGGLE_SECTIONS = ["about", "offerings", "features", "gallery", "testimonials", "visit"] as const satisfies readonly SectionType[];

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const ActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("rename_shop"), name: z.string().trim().min(2).max(80) }),
  z.object({ type: z.literal("update_detail"), field: z.enum(DETAIL_FIELDS), value: z.string().trim().min(1).max(200) }),
  z.object({ type: z.literal("set_price"), item: z.string(), price: z.string().trim().min(1).max(40) }),
  z.object({ type: z.literal("add_item"), name: z.string().trim().min(2).max(80), price: z.string().trim().max(40).optional() }),
  z.object({ type: z.literal("remove_item"), item: z.string() }),
  z.object({ type: z.literal("set_hours"), days: z.array(z.enum(DAYS)).min(1), open: hhmm, close: hhmm }),
  z.object({ type: z.literal("close_days"), days: z.array(z.enum(DAYS)).min(1) }),
  z.object({ type: z.literal("toggle_section"), section: z.enum(TOGGLE_SECTIONS), show: z.boolean() }),
  z.object({ type: z.literal("go"), tab: z.enum(TABS) }),
]);
export type Action = z.infer<typeof ActionSchema>;

/** One thing the player does in the page. Targets are data-agent values; "last:<prefix>" = the last element whose data-agent starts with prefix. */
export type Step =
  | { kind: "go"; tab: Tab }
  | { kind: "click"; target: string }
  | { kind: "fill"; target: string; value: string }
  | { kind: "select"; target: string; value: string }
  | { kind: "ensure"; target: string; on: boolean }; // a switch: click only if it isn't already in that state

export const tabOf = (a: Action): Tab =>
  a.type === "go" ? a.tab : a.type === "rename_shop" || a.type === "update_detail" ? "details" : a.type === "set_hours" || a.type === "close_days" ? "hours" : a.type === "toggle_section" ? "website" : "menu";

export function script(a: Action): Step[] {
  const go: Step = { kind: "go", tab: tabOf(a) };
  switch (a.type) {
    case "rename_shop":
      return [go, { kind: "fill", target: "dash.details.name", value: a.name }, { kind: "click", target: "dash.details.save" }];
    case "update_detail":
      return [go, { kind: "fill", target: `dash.details.${a.field}`, value: a.value }, { kind: "click", target: "dash.details.save" }];
    case "set_price":
      return [go, { kind: "fill", target: `dash.menu.price.${a.item}`, value: a.price }, { kind: "click", target: "dash.menu.save" }];
    case "add_item":
      return [
        go,
        { kind: "click", target: "dash.menu.add" },
        { kind: "fill", target: "last:dash.menu.name.", value: a.name },
        ...(a.price ? [{ kind: "fill", target: "last:dash.menu.price.", value: a.price } as Step] : []),
        { kind: "click", target: "dash.menu.save" },
      ];
    case "remove_item":
      return [go, { kind: "click", target: `dash.menu.remove.${a.item}` }, { kind: "click", target: "dash.menu.save" }];
    case "set_hours":
      return [
        go,
        ...a.days.flatMap((d): Step[] => [
          { kind: "ensure", target: `dash.hours.${d}.toggle`, on: true },
          { kind: "select", target: `dash.hours.${d}.open`, value: a.open },
          { kind: "select", target: `dash.hours.${d}.close`, value: a.close },
        ]),
        { kind: "click", target: "dash.hours.save" },
      ];
    case "close_days":
      return [go, ...a.days.map((d): Step => ({ kind: "ensure", target: `dash.hours.${d}.toggle`, on: false })), { kind: "click", target: "dash.hours.save" }];
    case "toggle_section":
      return [go, { kind: "ensure", target: `dash.site.${a.section}`, on: a.show }];
    case "go":
      return [go];
  }
}

/** The same change without the UI. */
export function apply(a: Action, profile: BusinessProfile, site?: SiteDoc): { profile: BusinessProfile; site?: SiteDoc } {
  const p = structuredClone(profile);
  switch (a.type) {
    case "rename_shop":
      p.name = a.name;
      break;
    case "update_detail":
      p[a.field] = a.value;
      break;
    case "set_price":
      p.offerings = p.offerings.map((o) => (o.id === a.item ? { ...o, price: a.price } : o));
      break;
    case "add_item":
      p.offerings = [...p.offerings, { id: nextOfferingId(p), name: a.name, ...(a.price ? { price: a.price } : {}) }];
      break;
    case "remove_item":
      p.offerings = p.offerings.filter((o) => o.id !== a.item);
      break;
    case "set_hours":
      p.hours = { ...(p.hours ?? ({} as Hours)) };
      for (const d of a.days) p.hours[d] = { open: a.open, close: a.close, closed: false };
      break;
    case "close_days":
      p.hours = { ...(p.hours ?? ({} as Hours)) };
      for (const d of a.days) p.hours[d] = { ...p.hours[d], closed: true };
      break;
    case "toggle_section":
      return { profile: p, site: site && { ...site, sections: site.sections.map((s) => (s.type === a.section ? { ...s, hidden: !a.show } : s)) } };
    case "go":
      break;
  }
  return { profile: p, site };
}

export function nextOfferingId(p: Pick<BusinessProfile, "offerings">): string {
  const taken = new Set(p.offerings.map((o) => o.id));
  let n = 1;
  while (taken.has(`o${n}`)) n++;
  return `o${n}`;
}

/** "1200" with an old price of "₹1,100/kg" → "₹1,200/kg": owners say the number, the unit stays. */
export function priceLike(said: string, old?: string): string {
  const s = said.trim();
  if (!/^\d[\d,]*(\.\d+)?$/.test(s)) return s.startsWith("₹") || !/^\d/.test(s) ? s : `₹${s}`;
  const n = Number(s.replace(/,/g, ""));
  const formatted = `₹${n.toLocaleString("en-IN")}`;
  const unit = old?.match(/\/\s*[\p{L}.]+|\s+(?:per|a|each)\s+[\p{L}.]+/u)?.[0];
  const prefix = old?.match(/^(from|starting|से)\s+/i)?.[0] ?? "";
  return `${prefix}${formatted}${unit ?? ""}`;
}

const DAY_NAME = {
  en: { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" },
  hi: { mon: "सोमवार", tue: "मंगलवार", wed: "बुधवार", thu: "गुरुवार", fri: "शुक्रवार", sat: "शनिवार", sun: "रविवार" },
} as const;

export function daysText(days: Day[], lang: "en" | "hi"): string {
  if (days.length === 7) return lang === "hi" ? "हर दिन" : "every day";
  if (days.length === 6 && !days.includes("sun")) return lang === "hi" ? "सोमवार से शनिवार" : "Monday to Saturday";
  const names = DAYS.filter((d) => days.includes(d)).map((d) => DAY_NAME[lang][d]);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} ${lang === "hi" ? "और" : "and"} ${names.at(-1)}` : names[0];
}

/** Plain time for people: "12:00" → "12 noon". */
export function timeWords(hm: string, lang: "en" | "hi"): string {
  const [h, m] = hm.split(":").map(Number);
  const mm = m ? `:${String(m).padStart(2, "0")}` : "";
  const h12 = h % 12 || 12;
  if (lang === "hi") return `${h < 4 ? "रात" : h < 12 ? "सुबह" : h < 16 ? "दोपहर" : h < 20 ? "शाम" : "रात"} ${h12}${mm} बजे`;
  if (h === 12 && !m) return "12 noon";
  if (h === 0 && !m) return "midnight";
  return `${h12}${mm} ${h < 12 ? "am" : "pm"}`;
}

const SECTION_NAME = {
  en: { about: "your story", offerings: "your menu", features: "highlights", gallery: "photos", testimonials: "customer reviews", visit: "visit us (hours & address)" },
  hi: { about: "आपकी कहानी", offerings: "मेन्यू", features: "ख़ास बातें", gallery: "फ़ोटो", testimonials: "ग्राहकों की राय", visit: "पता और समय" },
} as const;

const FIELD_NAME = {
  en: { ownerName: "owner's name", phone: "phone number", whatsapp: "WhatsApp number", address: "address", city: "city", landmark: "landmark" },
  hi: { ownerName: "मालिक का नाम", phone: "फ़ोन नंबर", whatsapp: "WhatsApp नंबर", address: "पता", city: "शहर", landmark: "पास की जगह" },
} as const;

/** The question the owner says yes to. Shows the before and after, so nothing changes by surprise. */
export function describe(a: Action, p: BusinessProfile, lang: "en" | "hi"): string {
  const item = (id: string) => p.offerings.find((o) => o.id === id);
  const hi = lang === "hi";
  switch (a.type) {
    case "rename_shop":
      return hi ? `दुकान का नाम "${p.name ?? ""}" से "${a.name}" कर दूँ?` : `Rename your shop from "${p.name ?? ""}" to "${a.name}"?`;
    case "update_detail": {
      const old = p[a.field];
      const f = FIELD_NAME[lang][a.field];
      return hi ? `${f} ${old ? `"${old}" से ` : ""}"${a.value}" कर दूँ?` : `Change your ${f}${old ? ` from "${old}"` : ""} to "${a.value}"?`;
    }
    case "set_price": {
      const o = item(a.item);
      return hi ? `${o?.name} का दाम ${o?.price ? `${o.price} से ` : ""}${a.price} कर दूँ?` : `Change ${o?.name}'s price${o?.price ? ` from ${o.price}` : ""} to ${a.price}?`;
    }
    case "add_item":
      return hi ? `मेन्यू में "${a.name}"${a.price ? ` (${a.price})` : ""} जोड़ दूँ?` : `Add "${a.name}"${a.price ? ` at ${a.price}` : ""} to your menu?`;
    case "remove_item":
      return hi ? `मेन्यू से "${item(a.item)?.name}" हटा दूँ?` : `Remove "${item(a.item)?.name}" from your menu?`;
    case "set_hours":
      return hi
        ? `${daysText(a.days, lang)} का समय ${timeWords(a.open, lang)} से ${timeWords(a.close, lang)} कर दूँ?`
        : `Set your hours on ${daysText(a.days, lang)} to ${timeWords(a.open, lang)} – ${timeWords(a.close, lang)}?`;
    case "close_days":
      return hi ? `${daysText(a.days, lang)} को दुकान बंद दिखा दूँ?` : `Show your shop as closed on ${daysText(a.days, lang)}?`;
    case "toggle_section":
      return hi
        ? `वेबसाइट पर "${SECTION_NAME.hi[a.section]}" ${a.show ? "दिखा" : "छिपा"} दूँ?`
        : `${a.show ? "Show" : "Hide"} ${SECTION_NAME.en[a.section]} on your website?`;
    case "go":
      return "";
  }
}

/** One question for several changes: "Do these 2 things? 1. … 2. …" */
export function describeAll(actions: Action[], p: BusinessProfile, lang: "en" | "hi"): string {
  const lines = actions.filter((a) => a.type !== "go").map((a) => describe(a, p, lang));
  if (lines.length <= 1) return lines[0] ?? "";
  const head = lang === "hi" ? `ये ${lines.length} बदलाव कर दूँ?` : `Make these ${lines.length} changes?`;
  return [head, ...lines.map((l, i) => `${i + 1}. ${l.replace(/\?$/, "").replace(/ कर दूँ$| दूँ$/, "")}`)].join("\n");
}
