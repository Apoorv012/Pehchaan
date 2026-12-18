import "server-only";
import { z } from "zod";
import { aiEnabled, generateJson } from "@/lib/ai/gemini";
import { DAYS, type BusinessProfile } from "@/lib/profile/schema";
import type { SiteDoc } from "@/lib/site/schema";
import { ActionSchema, DETAIL_FIELDS, priceLike, TABS, TOGGLE_SECTIONS, type Action } from "./actions";

export type CopilotReply =
  | { kind: "action"; actions: Action[] }
  | { kind: "answer"; reply: string }
  | { kind: "unsupported"; reply: string };

const TYPES = ["rename_shop", "update_detail", "set_price", "add_item", "remove_item", "set_hours", "close_days", "toggle_section", "go"] as const;

/** Flat on purpose: one object with optional fields is far more reliable from the model than a union. Code builds the typed action. */
const ChangeSchema = z.object({
  type: z.enum(TYPES),
  name: z.string().optional().describe("rename_shop: new shop name. add_item: the item's name"),
  item: z.string().optional().describe("set_price / remove_item: the item id from the list, e.g. o3"),
  price: z.string().optional().describe("set_price / add_item: the price as the owner said it, e.g. 1200 or ₹1,200/kg"),
  field: z.enum(DETAIL_FIELDS).optional(),
  value: z.string().optional().describe("update_detail: the new value"),
  days: z.array(z.enum(DAYS)).optional(),
  open: z.string().optional().describe("set_hours: 24-hour HH:MM"),
  close: z.string().optional().describe("set_hours: 24-hour HH:MM"),
  section: z.enum(TOGGLE_SECTIONS).optional(),
  show: z.boolean().optional(),
  tab: z.enum(TABS).optional(),
});
type Raw = z.infer<typeof ChangeSchema>;

const RawSchema = z.object({
  intent: z.enum(["action", "answer", "unsupported"]),
  changes: z.array(ChangeSchema).describe("For action: 1 to 3 changes, in the order they were asked"),
  reply: z.string().describe("For answer/unsupported: what to say to the owner, in their language, 1-2 short sentences. For action: empty."),
});

function snapshot(p: BusinessProfile, site?: SiteDoc): string {
  const hours = p.hours ? DAYS.map((d) => `${d}: ${p.hours![d].closed ? "closed" : `${p.hours![d].open}-${p.hours![d].close}`}`).join(", ") : "not set";
  return [
    `Shop name: ${p.name ?? "?"}`,
    `Owner: ${p.ownerName ?? "?"}; phone ${p.phone ?? "?"}; WhatsApp ${p.whatsapp ?? p.phone ?? "?"}; address ${p.address ?? "?"}; city ${p.city ?? "?"}; landmark ${p.landmark ?? "?"}`,
    `Menu items (id: name, price):\n${p.offerings.map((o) => `  ${o.id}: ${o.name}, ${o.price ?? "no price"}`).join("\n") || "  (none)"}`,
    `Hours: ${hours}`,
    site ? `Website sections: ${site.sections.filter((s) => s.type !== "hero" && s.type !== "footer").map((s) => `${s.type}${s.hidden ? " (hidden)" : ""}`).join(", ")}` : "",
  ].join("\n");
}

const prompt = (utterance: string, p: BusinessProfile, site: SiteDoc | undefined, lang: "en" | "hi") => `You are the assistant inside a website dashboard for a small Indian shop owner who is not used to computers. They speak Hindi, English or Hinglish.
Turn what they said into changes from this list (usually one; up to 3 if they asked for several things at once), or answer a question about their shop, or say it isn't something you can do yet.

Changes you can make:
- rename_shop (name)
- update_detail (field: ${DETAIL_FIELDS.join(" | ")}, value)
- set_price (item: an id from the menu list, price)
- add_item (name, price optional)
- remove_item (item id)
- set_hours (days, open, close in 24-hour HH:MM). "subah 10 se raat 9" → 10:00, 21:00. "dopahar 12" → 12:00.
- close_days (days)
- toggle_section (section: ${TOGGLE_SECTIONS.join(" | ")}, show true/false). "photos hata do" → gallery, false.
- go (tab: ${TABS.join(" | ")}) when they only want to see something.

Their shop right now:
${snapshot(p, site)}

Rules:
- Use only what they said. If something needed is missing or unclear (which item? what price?), use intent "unsupported" and ask one short question in reply.
- Questions about the shop ("what time do I close on Sunday?") → intent "answer", answer from the data above.
- Anything else (orders, payments, photos upload, ads) → intent "unsupported", say briefly that you can't do that yet.
- reply in ${lang === "hi" ? "Hindi (Devanagari)" : "simple English"}.

They said: "${utterance}"`;

/** Fuzzy item lookup: the model sometimes returns a name instead of an id. */
function findItem(p: BusinessProfile, ref?: string): string | undefined {
  if (!ref) return undefined;
  const r = ref.toLowerCase().trim();
  return (p.offerings.find((o) => o.id === ref) ?? p.offerings.find((o) => o.name.toLowerCase() === r) ?? p.offerings.find((o) => o.name.toLowerCase().includes(r) || r.includes(o.name.toLowerCase())))?.id;
}

/** Raw model output → a checked action, or null if it doesn't hold together. */
export function toAction(raw: Raw, p: BusinessProfile): Action | null {
  const item = findItem(p, raw.item ?? raw.name);
  const old = p.offerings.find((o) => o.id === item)?.price;
  const candidate =
    raw.type === "set_price" ? { type: raw.type, item, price: raw.price && priceLike(raw.price, old) }
    : raw.type === "add_item" ? { type: raw.type, name: raw.name, price: raw.price ? priceLike(raw.price) : undefined }
    : raw.type === "remove_item" ? { type: raw.type, item }
    : raw.type === "rename_shop" ? { type: raw.type, name: raw.name ?? raw.value }
    : raw.type === "update_detail" ? { type: raw.type, field: raw.field, value: raw.value }
    : raw.type === "set_hours" ? { type: raw.type, days: raw.days, open: raw.open?.padStart(5, "0"), close: raw.close?.padStart(5, "0") }
    : raw.type === "close_days" ? { type: raw.type, days: raw.days }
    : raw.type === "toggle_section" ? { type: raw.type, section: raw.section, show: raw.show }
    : raw.type === "go" ? { type: raw.type, tab: raw.tab }
    : null;
  const parsed = ActionSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

/** A few common requests understood without AI (no key, or the API is down). */
export function ruleParse(utterance: string, p: BusinessProfile): Action | null {
  const u = utterance.toLowerCase();
  const num = u.match(/(\d[\d,]*)/)?.[1];
  const item = p.offerings.find((o) => u.includes(o.name.toLowerCase()));
  if (item && num && /(price|rate|daam|दाम|keemat|कीमत|₹|rs|rupe)/.test(u)) {
    return { type: "set_price", item: item.id, price: priceLike(num, item.price) };
  }
  const rename = utterance.match(/(?:rename|change)\s+(?:my\s+)?(?:shop|business|store)(?:\s+name)?\s+to\s+(.+)$/i);
  if (rename) return { type: "rename_shop", name: rename[1].replace(/[."']+$/g, "").trim() };
  return null;
}

const CANT = { en: "Sorry, I didn't understand that. You can say things like “change kaju katli price to 1200”.", hi: "माफ़ कीजिए, मैं समझ नहीं पाई। आप कह सकते हैं: “काजू कतली का दाम 1200 कर दो”।" };

/** Drop section switches for sections this site doesn't have, or that are already the way asked. */
export function feasible(actions: Action[], site: SiteDoc | undefined): Action[] {
  return actions.filter((a) => {
    if (a.type !== "toggle_section") return true;
    const sec = site?.sections.find((x) => x.type === a.section);
    return !!sec && !sec.hidden !== a.show;
  });
}

const NO_SECTION = { en: "Your website doesn't have that section, or it is already the way you asked. Nothing to change.", hi: "आपकी वेबसाइट में वह हिस्सा नहीं है, या वह पहले से वैसा ही है। कुछ बदलने की ज़रूरत नहीं।" };

export async function interpret(utterance: string, p: BusinessProfile, site: SiteDoc | undefined, lang: "en" | "hi"): Promise<CopilotReply> {
  const text = utterance.trim();
  if (!text) return { kind: "unsupported", reply: CANT[lang] };
  if (aiEnabled()) {
    try {
      const raw = await generateJson({ schema: RawSchema, prompt: prompt(text, p, site, lang), timeoutMs: 20_000, temperature: 0.1 });
      if (raw.intent === "answer") return { kind: "answer", reply: raw.reply };
      if (raw.intent === "unsupported") return { kind: "unsupported", reply: raw.reply || CANT[lang] };
      const checked = raw.changes.slice(0, 3).map((c) => toAction(c, p)).filter((a): a is Action => !!a);
      const actions = feasible(checked, site);
      if (actions.length) return { kind: "action", actions };
      if (checked.length) return { kind: "answer", reply: NO_SECTION[lang] };
    } catch (e) {
      console.warn("[copilot] AI failed, trying simple rules:", (e as Error).message);
    }
  }
  const ruled = ruleParse(text, p);
  return ruled ? { kind: "action", actions: [ruled] } : { kind: "unsupported", reply: CANT[lang] };
}
