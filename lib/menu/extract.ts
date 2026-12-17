import "server-only";
import { generateJson, withFallback, type ImageInput } from "@/lib/ai/gemini";
import { fetchPage } from "@/lib/net/fetchPage";
import { ExtractedMenuSchema, fromExtracted, parseMenuText, type MenuItem } from "./items";

/**
 * Turn a menu photo, a listing page or the owner's own words into menu items.
 * The model only reads what is there; code formats prices and removes duplicates.
 */

export type ExtractResult =
  | { ok: true; items: MenuItem[]; usedAi: boolean }
  | { ok: false; reason: "no-items" | "ai-unavailable" | "link-unreadable" | "invalid-url"; usedAi: boolean };

const RULES = `Extract the products or services this small Indian business sells, with prices.
Only include what is actually written or said. Never invent items, prices or descriptions.
Keep item names in the language and spelling used (Hindi names in Devanagari stay Devanagari, Hinglish stays Hinglish).
Prices are in rupees: put a single amount in "price" as digits only; use "priceText" only for ranges, "from …", "on request".
Put the unit (kg, piece, plate, 250 g, dozen, hour…) in "unit" if shown. Skip taxes, phone numbers, addresses, offers and section headings.`;

const ctx = (category?: string) => (category ? `The business is a ${category}.` : "");

export async function extractFromImages(images: ImageInput[], category?: string): Promise<ExtractResult> {
  const r = await withFallback(
    "menu photo",
    () =>
      generateJson({
        schema: ExtractedMenuSchema,
        system: RULES,
        prompt: `${ctx(category)} These are photos of their menu, rate card or price board. Read every item and price you can see. If a photo is not a menu or price list, ignore it.`,
        images,
        timeoutMs: 45_000,
        temperature: 0.1,
      }),
    () => null,
  );
  if (!r.value) return { ok: false, reason: "ai-unavailable", usedAi: false }; // photos need the model; no fallback
  const items = fromExtracted(r.value);
  return items.length ? { ok: true, items, usedAi: true } : { ok: false, reason: "no-items", usedAi: true };
}

export async function extractFromText(text: string, category?: string): Promise<ExtractResult> {
  const r = await withFallback(
    "menu text",
    async () =>
      fromExtracted(
        await generateJson({
          schema: ExtractedMenuSchema,
          system: RULES,
          prompt: `${ctx(category)} The owner said or typed this (it may be Hindi, English or Hinglish, maybe from speech recognition):\n"""${text.slice(0, 4000)}"""`,
          timeoutMs: 15_000,
          temperature: 0.1,
        }),
      ),
    () => parseMenuText(text),
  );
  return r.value.length ? { ok: true, items: r.value, usedAi: r.usedAi } : { ok: false, reason: "no-items", usedAi: r.usedAi };
}

export async function extractFromLink(url: string, category?: string): Promise<ExtractResult> {
  const page = await fetchPage(url);
  if (!page.ok) return { ok: false, reason: page.reason === "invalid-url" ? "invalid-url" : "link-unreadable", usedAi: false };
  // Listing sites put a lot of chrome around the products; a few thousand words is plenty.
  const text = page.text.slice(0, 24_000);
  if (text.length < 80) return { ok: false, reason: "link-unreadable", usedAi: false };
  const r = await withFallback(
    "menu link",
    async () =>
      fromExtracted(
        await generateJson({
          schema: ExtractedMenuSchema,
          system: RULES,
          prompt: `${ctx(category)} This is the text of their listing page (${page.title ?? page.url}). Pull out only their own products/services and prices, not ads or other sellers.\n"""${text}"""`,
          timeoutMs: 30_000,
          temperature: 0.1,
        }),
      ),
    () => [] as MenuItem[],
  );
  if (!r.usedAi) return { ok: false, reason: "ai-unavailable", usedAi: false };
  return r.value.length ? { ok: true, items: r.value, usedAi: true } : { ok: false, reason: "link-unreadable", usedAi: true };
}
