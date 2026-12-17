import "server-only";
import { generateJson, type ImageInput } from "@/lib/ai/gemini";
import { fetchImage, fetchPage } from "@/lib/net/fetchPage";
import { cleanHex, TraitsSchema, type Traits } from "./brief";

/**
 * Read design traits (never content) from an example the owner likes: a screenshot,
 * a link (website / Pinterest pin) or their own description.
 */

const RULES = `You are a senior web designer describing the visual style of an example, so a different website can be designed in a similar spirit.
Describe only abstract style: colours, light/dark, heading type, corner shapes, spacing, decoration, mood.
Never describe or reuse the content, brand, logo, text or layout of the example.
Colours: give the 3-6 most visually important as #RRGGBB, background first, then the strongest accent colours.`;

const fixPalette = (t: Traits): Traits => ({ ...t, palette: t.palette.map(cleanHex).filter((c): c is string => !!c).slice(0, 6), vibeWords: t.vibeWords.slice(0, 5) });

export async function analyseStyleImage(image: ImageInput): Promise<Traits> {
  const t = await generateJson({ schema: TraitsSchema, system: RULES, prompt: "Describe the visual style of this website or design.", images: [image], timeoutMs: 40_000, temperature: 0.2 });
  return fixPalette(t);
}

export async function analyseStyleText(text: string): Promise<Traits> {
  const t = await generateJson({
    schema: TraitsSchema,
    system: RULES,
    prompt: `A shop owner described how they want their website to look (may be Hindi, English or Hinglish):\n"""${text.slice(0, 1500)}"""\nTurn this into style traits. Pick colours that match what they said (e.g. "maroon and gold" → deep maroon, warm gold, cream background).`,
    timeoutMs: 15_000,
    temperature: 0.3,
  });
  return fixPalette(t);
}

/** A link: the page's share image (Pinterest pins, most sites) is the best picture of its look. */
export async function analyseStyleLink(url: string): Promise<{ traits: Traits; title?: string } | { error: "unreadable" | "invalid-url" | "ai-unavailable" }> {
  const page = await fetchPage(url);
  if (!page.ok) return { error: page.reason === "invalid-url" ? "invalid-url" : "unreadable" };
  const img = page.ogImage ? await fetchImage(page.ogImage) : null;
  if (img) return { traits: await analyseStyleImage(img), title: page.title };
  // No image: describe from the page's colours and words.
  const colours = [...new Set(page.html.match(/#[0-9a-f]{6}\b/gi) ?? [])].slice(0, 30).join(", ");
  const t = await generateJson({
    schema: TraitsSchema,
    system: RULES,
    prompt: `No screenshot is available. From this page's title, theme colour and the colours in its CSS, infer its style.\nTitle: ${page.title ?? ""}\nTheme colour: ${page.themeColor ?? "none"}\nColours used: ${colours || "none"}\nText sample: ${page.text.slice(0, 1200)}`,
    timeoutMs: 15_000,
    temperature: 0.3,
  });
  return { traits: fixPalette(t), title: page.title };
}

// ---------- no-AI fallback for descriptions ----------

const COLOUR_WORDS: [RegExp, string][] = [
  [/maroon|मरून|kattha/i, "#7B1E2B"],
  [/gold|golden|सुनहरा|sunehra/i, "#C99A2E"],
  [/red|लाल|laal|lal\b/i, "#B3261E"],
  [/orange|kesari|saffron|केसरिया|नारंगी/i, "#E8731A"],
  [/yellow|पीला|peela|haldi/i, "#F2C230"],
  [/pink|rani|गुलाबी|gulabi/i, "#D6336C"],
  [/green|हरा|hara/i, "#2F7D4F"],
  [/blue|नीला|neela/i, "#1E4FA3"],
  [/purple|बैंगनी|jamuni/i, "#6B3FA0"],
  [/black|काला|kala/i, "#151515"],
  [/white|सफ़ेद|safed/i, "#FFFFFF"],
  [/cream|off.?white|beige/i, "#FBF4E6"],
  [/brown|भूरा|bhura|wood/i, "#7A4B2A"],
];

/** When the model is unavailable: pick traits from keywords in the owner's description. */
export function traitsFromKeywords(text: string): Traits {
  const has = (re: RegExp) => re.test(text);
  const palette = COLOUR_WORDS.filter(([re]) => has(re)).map(([, hex]) => hex);
  const dark = has(/dark|black|night|काला|गहरा/i);
  const traditional = has(/traditional|wedding|shaadi|festive|royal|पारंपरिक|शादी|desi|ethnic/i);
  const simple = has(/simple|minimal|clean|साफ़|सादा|sada/i);
  const bright = has(/bright|colou?rful|chatak|चटक|rangeen|रंगीन|fun/i);
  return {
    palette: palette.length ? [dark ? "#141414" : "#FFFBF3", ...palette] : [],
    lightOrDark: dark ? "dark" : "light",
    headingMood: traditional ? "serif" : bright ? "display" : "sans",
    shapes: simple ? "sharp" : "soft",
    density: simple ? "airy" : "balanced",
    ornament: traditional ? "rich" : simple ? "none" : "subtle",
    colourMood: bright ? "vibrant" : traditional ? "warm" : simple ? "neutral" : "warm",
    vibeWords: [traditional && "traditional", simple && "simple", bright && "lively", dark && "elegant"].filter((w): w is string => !!w),
  };
}
