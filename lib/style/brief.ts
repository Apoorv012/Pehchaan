import { z } from "zod";
import type { Lang } from "@/lib/i18n";
import { contrast, hexToRgb } from "@/lib/site/contrast";

/**
 * StyleBrief: what the owner likes, in abstract design traits, never "copy site X".
 * Traits come from three places: liked library screenshots (pre-analysed, see inspiration/library.json),
 * the owner's own examples (links/screenshots, analysed by the vision model) and their description.
 * Combining them is plain code: a vote per trait. What most likes agree on is `shared`;
 * where they split (light vs dark, serif vs sans) becomes a `difference` axis, and the
 * 3 generated versions spread along those axes.
 */

export const TraitsSchema = z.object({
  palette: z.array(z.string()).describe("3-6 dominant colours as #RRGGBB, most prominent first"),
  lightOrDark: z.enum(["light", "dark"]),
  headingMood: z.enum(["serif", "sans", "display", "handwritten"]).describe("Look of the big headings"),
  shapes: z.enum(["sharp", "soft", "round"]).describe("Corners of buttons, cards and images"),
  density: z.enum(["airy", "balanced", "dense"]),
  ornament: z.enum(["none", "subtle", "rich"]).describe("Decorative patterns, borders, motifs"),
  colourMood: z.enum(["warm", "cool", "neutral", "vibrant", "earthy", "pastel"]),
  vibeWords: z.array(z.string()).describe("3-5 short English words for the feeling, e.g. traditional, festive, calm"),
});
export type Traits = z.infer<typeof TraitsSchema>;

export const AXES = ["lightOrDark", "headingMood", "shapes", "density", "ornament", "colourMood"] as const;
export type Axis = (typeof AXES)[number];
export type AxisValue<A extends Axis> = Traits[A];

export type StyleBrief = {
  shared: { [A in Axis]?: Traits[A] } & { palette: string[]; vibeWords: string[] };
  differences: { axis: Axis; values: string[] }[];
  description?: string; // the owner's own words, passed to the generator as-is
  sources: number;
};

const HEX = /^#[0-9a-f]{6}$/i;
export const cleanHex = (c: string) => (HEX.test(c.trim()) ? c.trim().toUpperCase() : null);

function vote<T extends string>(values: T[]): { winner?: T; split?: T[] } {
  if (!values.length) return {};
  const counts = new Map<T, number>();
  values.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const [top, topN] = ranked[0];
  const n = values.length;
  // Two or more values each liked at least a third of the time (and at least twice): a real split.
  const strong = ranked.filter(([, c]) => c >= 2 && c / n >= 1 / 3).map(([v]) => v);
  return { winner: topN / n >= 0.5 || n <= 2 ? top : strong.length ? undefined : top, split: strong.length >= 2 ? strong : undefined };
}

const distance = (a: string, b: string) => {
  const [x, y] = [hexToRgb(a), hexToRgb(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};

/** Merge every palette into ≤6 representative colours: earlier colours weigh more, near-duplicates merge. */
export function mergePalettes(palettes: string[][]): string[] {
  const clusters: { hex: string; weight: number }[] = [];
  for (const pal of palettes) {
    pal.forEach((raw, i) => {
      const hex = cleanHex(raw);
      if (!hex) return;
      const w = 1 / (i + 1);
      const near = clusters.find((c) => distance(c.hex, hex) < 48);
      if (near) near.weight += w;
      else clusters.push({ hex, weight: w });
    });
  }
  return clusters
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 6)
    .map((c) => c.hex);
}

export function buildBrief(traits: Traits[], description?: string): StyleBrief {
  const shared: StyleBrief["shared"] = { palette: mergePalettes(traits.map((t) => t.palette)), vibeWords: [] };
  const differences: StyleBrief["differences"] = [];
  for (const axis of AXES) {
    const v = vote(traits.map((t) => t[axis]));
    if (v.winner) (shared as Record<string, unknown>)[axis] = v.winner;
    if (v.split) differences.push({ axis, values: v.split });
  }
  const words = new Map<string, number>();
  traits.flatMap((t) => t.vibeWords.map((w) => w.toLowerCase().trim())).forEach((w) => w && words.set(w, (words.get(w) ?? 0) + 1));
  shared.vibeWords = [...words.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([w]) => w);
  return { shared, differences, description: description?.trim() || undefined, sources: traits.length };
}

// ---------- showing the brief to the owner, in plain words ----------

export type TraitKey = `${Axis}` | "palette" | `vibe:${string}`;

const WORDS: Record<Lang, Record<string, string>> = {
  en: {
    "lightOrDark:light": "Light backgrounds",
    "lightOrDark:dark": "Dark backgrounds",
    "headingMood:serif": "Classic headings",
    "headingMood:sans": "Clean, modern headings",
    "headingMood:display": "Bold, eye-catching headings",
    "headingMood:handwritten": "Handwritten-style headings",
    "shapes:sharp": "Sharp corners",
    "shapes:soft": "Softly rounded corners",
    "shapes:round": "Very round shapes",
    "density:airy": "Lots of space",
    "density:balanced": "Balanced spacing",
    "density:dense": "Lots of information",
    "ornament:none": "No decoration",
    "ornament:subtle": "A little decoration",
    "ornament:rich": "Rich patterns and decoration",
    "colourMood:warm": "Warm colours",
    "colourMood:cool": "Cool colours",
    "colourMood:neutral": "Quiet, neutral colours",
    "colourMood:vibrant": "Bright, lively colours",
    "colourMood:earthy": "Earthy colours",
    "colourMood:pastel": "Soft pastel colours",
    palette: "These colours",
  },
  hi: {
    "lightOrDark:light": "हल्का बैकग्राउंड",
    "lightOrDark:dark": "गहरा बैकग्राउंड",
    "headingMood:serif": "क्लासिक हेडिंग",
    "headingMood:sans": "साफ़, मॉडर्न हेडिंग",
    "headingMood:display": "बड़ी, ध्यान खींचने वाली हेडिंग",
    "headingMood:handwritten": "हाथ से लिखी जैसी हेडिंग",
    "shapes:sharp": "सीधे कोने",
    "shapes:soft": "हल्के गोल कोने",
    "shapes:round": "गोल आकार",
    "density:airy": "खुली, साफ़ जगह",
    "density:balanced": "संतुलित जगह",
    "density:dense": "ज़्यादा जानकारी",
    "ornament:none": "कोई सजावट नहीं",
    "ornament:subtle": "थोड़ी सजावट",
    "ornament:rich": "भरपूर सजावट और डिज़ाइन",
    "colourMood:warm": "गर्म रंग",
    "colourMood:cool": "ठंडे रंग",
    "colourMood:neutral": "हल्के, सादे रंग",
    "colourMood:vibrant": "चटक, खिले रंग",
    "colourMood:earthy": "मिट्टी जैसे रंग",
    "colourMood:pastel": "हल्के पेस्टल रंग",
    palette: "ये रंग",
  },
};

/** The brief as removable chips: "You like: warm colours, classic headings, lots of space". */
export function describeBrief(brief: StyleBrief, lang: Lang): { key: TraitKey; label: string; colours?: string[] }[] {
  const out: { key: TraitKey; label: string; colours?: string[] }[] = [];
  if (brief.shared.palette.length) out.push({ key: "palette", label: WORDS[lang].palette, colours: brief.shared.palette.slice(0, 5) });
  for (const axis of AXES) {
    const v = brief.shared[axis];
    if (v) out.push({ key: axis, label: WORDS[lang][`${axis}:${v}`] ?? v });
  }
  for (const w of brief.shared.vibeWords) out.push({ key: `vibe:${w}`, label: lang === "hi" ? (VIBE_HI[w] ?? w) : w });
  return out;
}

/** Feeling words come from the model in English (they also go into prompts); shown in Hindi on Hindi screens. */
const VIBE_HI: Record<string, string> = {
  accessible: "सबके लिए आसान", approachable: "अपनापन", artisanal: "हाथ का काम", artistic: "कलात्मक", atmospheric: "माहौल वाला",
  bold: "दमदार", bridal: "दुल्हन वाला", calm: "शांत", charming: "मनमोहक", cheerful: "खुशनुमा", chic: "स्टाइलिश", classic: "क्लासिक",
  clean: "साफ़-सुथरा", colourful: "रंग-बिरंगा", colorful: "रंग-बिरंगा", cosy: "आरामदायक", cozy: "आरामदायक", craft: "कारीगरी",
  cultural: "सांस्कृतिक", earthy: "मिट्टी जैसा", editorial: "पत्रिका जैसा", educational: "सीखने वाला", elegant: "सुरुचिपूर्ण",
  energetic: "जोशीला", festive: "त्योहार जैसा", fresh: "ताज़ा", friendly: "दोस्ताना", fun: "मज़ेदार", grand: "भव्य",
  heritage: "विरासत", homely: "घर जैसा", hospitable: "मेहमाननवाज़", inviting: "बुलाता हुआ", literary: "साहित्यिक",
  luxurious: "शाही", minimal: "सादा", minimalist: "सादा", modern: "आधुनिक", natural: "प्राकृतिक", nostalgic: "पुरानी यादें",
  organic: "प्राकृतिक", playful: "चंचल", polished: "निखरा हुआ", premium: "प्रीमियम", professional: "पेशेवर", radiant: "चमकदार",
  refined: "नफ़ासत वाला", royal: "शाही", rustic: "देसी", simple: "सादा", sophisticated: "परिष्कृत", sweet: "मीठा",
  traditional: "पारंपरिक", trustworthy: "भरोसेमंद", vibrant: "चटक", warm: "गर्मजोशी", welcoming: "स्वागत करता",
};

/** The owner tapped × on a chip: drop that trait (and any split on that axis) from the brief. */
export function removeTrait(brief: StyleBrief, key: TraitKey): StyleBrief {
  const shared = { ...brief.shared };
  if (key === "palette") shared.palette = [];
  else if (key.startsWith("vibe:")) shared.vibeWords = shared.vibeWords.filter((w) => `vibe:${w}` !== key);
  else delete (shared as Record<string, unknown>)[key];
  return { ...brief, shared, differences: key.startsWith("vibe:") || key === "palette" ? brief.differences : brief.differences.filter((d) => d.axis !== key) };
}

export const applyRemovals = (brief: StyleBrief, removed: TraitKey[]) => removed.reduce(removeTrait, brief);

/** Is this palette usable as a site background colour (light enough / dark enough for text)? */
export const goodBackground = (hex: string) => contrast(hex, "#111111") >= 12 || contrast(hex, "#FFFFFF") >= 12;
