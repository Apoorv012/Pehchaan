import type { Lang } from "@/lib/i18n";
import type { BusinessProfile, CategoryKey } from "@/lib/profile/schema";
import { AXES, describeBrief, goodBackground, type Axis, type StyleBrief, type Traits } from "@/lib/style/brief";
import { contrast, ensureContrast, hexToRgb, isDark, rgbToHex } from "./contrast";
import { LAYOUTS, type FontKey, type Layout, type Theme } from "./schema";

/**
 * How the 3 versions differ. Code decides this, not the model:
 *   v1: closest to what the owner liked (the shared traits; first value on any split).
 *   v2/v3: each moves along one axis where the owner's likes disagreed (light vs dark, serif vs sans…),
 *          or, if everything agreed, a calmer and a bolder take on the same brief.
 * Each version also gets a deterministic starting theme, which the model may refine.
 */

export type FullTraits = Omit<Traits, "vibeWords" | "palette"> & { palette: string[]; vibeWords: string[] };

export type VersionPlan = {
  index: 0 | 1 | 2;
  kind: "closest" | "axis" | "calmer" | "bolder";
  label: Record<Lang, string>;
  traits: FullTraits;
  theme: Theme; // starting point
  layout: Layout; // one layout family per version keeps each version coherent
};

/** Sensible starting traits per kind of business, for anything the owner didn't express. */
const CATEGORY_DEFAULTS: Record<CategoryKey, Omit<FullTraits, "palette" | "vibeWords">> = {
  sweets_bakery: { lightOrDark: "light", headingMood: "serif", shapes: "soft", density: "balanced", ornament: "subtle", colourMood: "warm" },
  restaurant: { lightOrDark: "light", headingMood: "display", shapes: "soft", density: "balanced", ornament: "subtle", colourMood: "warm" },
  salon: { lightOrDark: "light", headingMood: "serif", shapes: "round", density: "airy", ornament: "none", colourMood: "pastel" },
  clothing: { lightOrDark: "light", headingMood: "serif", shapes: "sharp", density: "airy", ornament: "subtle", colourMood: "earthy" },
  kirana: { lightOrDark: "light", headingMood: "sans", shapes: "round", density: "dense", ornament: "none", colourMood: "vibrant" },
  clinic: { lightOrDark: "light", headingMood: "sans", shapes: "round", density: "airy", ornament: "none", colourMood: "cool" },
  services: { lightOrDark: "light", headingMood: "sans", shapes: "soft", density: "balanced", ornament: "none", colourMood: "cool" },
  coaching: { lightOrDark: "light", headingMood: "sans", shapes: "soft", density: "balanced", ornament: "none", colourMood: "vibrant" },
  other: { lightOrDark: "light", headingMood: "sans", shapes: "soft", density: "balanced", ornament: "none", colourMood: "warm" },
};

const MOOD_PALETTES: Record<Traits["colourMood"], string[]> = {
  warm: ["#FFF7EC", "#9A2E14", "#E0A21B", "#3A2016"],
  cool: ["#F5F8FB", "#1F5D8C", "#3FA7A0", "#14222E"],
  neutral: ["#FAFAF8", "#2B2B2B", "#B08D57", "#1A1A1A"],
  vibrant: ["#FFFDF7", "#E2363E", "#FFB300", "#1B1B1B"],
  earthy: ["#F6F1E7", "#6B4226", "#7C8B4E", "#2A2119"],
  pastel: ["#FFF8F6", "#C2577A", "#8FBFB3", "#3B2A30"],
};

const DEVANAGARI_FONTS: FontKey[] = ["rozha", "yatra", "poppins", "mukta"];
export const fontsFor = (lang: Lang): FontKey[] => (lang === "hi" ? DEVANAGARI_FONTS : ["playfair", "dmserif", "rozha", "yatra", "poppins", "inter", "nunito", "mukta", "lora"]);

const HEADING_FONTS: Record<Lang, Record<Traits["headingMood"], FontKey[]>> = {
  en: { serif: ["playfair", "dmserif"], sans: ["poppins", "inter"], display: ["rozha", "dmserif", "yatra"], handwritten: ["yatra", "nunito"] },
  hi: { serif: ["rozha"], sans: ["poppins", "mukta"], display: ["yatra", "rozha"], handwritten: ["yatra"] },
};
const BODY_FONTS: Record<Lang, Record<Traits["headingMood"], FontKey>> = {
  en: { serif: "lora", sans: "inter", display: "nunito", handwritten: "nunito" },
  hi: { serif: "mukta", sans: "mukta", display: "poppins", handwritten: "mukta" },
};

export function resolveTraits(brief: StyleBrief | undefined, category: CategoryKey = "other"): FullTraits {
  const base = { ...CATEGORY_DEFAULTS[category] };
  for (const a of AXES) {
    const v = brief?.shared[a];
    if (v) (base as Record<string, unknown>)[a] = v;
  }
  return { ...base, palette: brief?.shared.palette ?? [], vibeWords: brief?.shared.vibeWords ?? [] };
}

const saturation = (hex: string) => {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
};

/** Deterministic theme from traits. `variant` (0–2) picks different fonts/colours so versions differ. */
export function themeFromTraits(t: FullTraits, lang: Lang, variant: number, name: string): Theme {
  const pal = t.palette.length >= 2 ? t.palette : MOOD_PALETTES[t.colourMood];
  const dark = t.lightOrDark === "dark";
  const bgCandidates = pal.filter((c) => goodBackground(c) && isDark(c) === dark);
  const bg = bgCandidates[0] ?? (dark ? "#16120F" : "#FFFBF5");
  // In the owner's order of preference (the palette is weighted by how often/prominently they liked it).
  const usable = (c: string) => {
    const max = Math.max(...hexToRgb(c));
    return c !== bg && saturation(c) > 0.25 && max > 70 && contrast(c, "#FFFFFF") > 1.6; // not near-black or near-white
  };
  const colourful = pal.filter(usable);
  const fallback = dark ? "#E0A21B" : "#9A2E14";
  let primary = colourful[variant % Math.max(1, colourful.length)] ?? fallback;
  if (t.colourMood === "vibrant") {
    // Bolder: the most saturated liked colour other than the first choice, pushed to full strength.
    const bySat = [...colourful].sort((a, b) => saturation(b) - saturation(a));
    primary = withHsl(bySat.find((c) => c !== colourful[0]) ?? bySat[0] ?? MOOD_PALETTES.vibrant[1], (h, s, l) => [h, Math.max(s, 0.78), Math.min(Math.max(l, 0.4), 0.52)]);
  } else if (variant > 0 && t.ornament === "none" && t.density === "airy") {
    // Calmer: the owner's main colour, softened.
    primary = withHsl(colourful[0] ?? fallback, (h, s, l) => [h, Math.min(s, 0.42), Math.min(Math.max(l, 0.32), 0.45)]);
  }
  const accent = colourful.find((c) => c !== primary && contrast(c, primary) > 1.4) ?? MOOD_PALETTES[t.colourMood][2];
  const surface = mixTowards(bg, dark ? "#FFFFFF" : primary, dark ? 0.07 : 0.07);
  const text = dark ? "#FBF6EE" : "#1C1714";
  const heads = HEADING_FONTS[lang][t.headingMood];
  const theme: Theme = {
    name,
    palette: { bg, surface, text, muted: mixTowards(text, bg, 0.38), primary, primaryText: "#FFFFFF", accent },
    fonts: { heading: heads[variant % heads.length], body: BODY_FONTS[lang][t.headingMood] },
    radius: t.shapes === "sharp" ? "none" : t.shapes === "round" ? "round" : "soft",
    buttonStyle: t.shapes === "round" ? "pill" : t.ornament === "none" && t.density === "airy" ? "outline" : "solid",
    spacing: t.density === "airy" ? "airy" : t.density === "dense" ? "compact" : "comfortable",
  };
  return ensureContrast(theme);
}

function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

function fromHsl(h: number, s: number, l: number): string {
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const ch = (t: number) => {
    t = (t + 1) % 1;
    const v = t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
    return Math.round(v * 255);
  };
  return rgbToHex([ch(h + 1 / 3), ch(h), ch(h - 1 / 3)]);
}

/** Adjust a colour in HSL space. */
export const withHsl = (hex: string, f: (h: number, s: number, l: number) => [number, number, number]) => fromHsl(...f(...toHsl(hex)));

/**
 * The model may refine shades, but the 3 versions were planned to differ in colour: keep its
 * colours only when they stay in the planned family (same hue area, same light/dark background).
 */
export function keepPlannedColours(planned: Theme["palette"], proposed: Record<string, string>): Theme["palette"] {
  const hueGap = (a: string, b: string) => {
    const d = Math.abs(toHsl(a)[0] - toHsl(b)[0]);
    return Math.min(d, 1 - d) * 360;
  };
  const out = { ...planned };
  for (const k of Object.keys(planned) as (keyof Theme["palette"])[]) {
    const v = proposed[k]?.trim().toUpperCase();
    if (!v || !/^#[0-9A-F]{6}$/.test(v)) continue;
    const want = planned[k];
    if (k === "bg" || k === "surface") {
      if (isDark(v) === isDark(want)) out[k] = v;
    } else if (k === "primary" || k === "accent") {
      // Greys have no meaningful hue; otherwise stay within ~35° of the planned colour.
      if (toHsl(want)[1] < 0.15 || hueGap(v, want) <= 35) out[k] = v;
    } else out[k] = v;
  }
  return out;
}

function mixTowards(a: string, b: string, amount: number): string {
  const [x, y] = [hexToRgb(a), hexToRgb(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * amount).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

const FLIP: Record<Axis, (v: string) => string> = {
  lightOrDark: (v) => (v === "dark" ? "light" : "dark"),
  headingMood: (v) => (v === "sans" ? "serif" : "sans"),
  shapes: (v) => (v === "round" ? "sharp" : "round"),
  density: (v) => (v === "airy" ? "balanced" : "airy"),
  ornament: (v) => (v === "rich" ? "none" : "rich"),
  colourMood: (v) => (v === "vibrant" ? "neutral" : "vibrant"),
};

const LABELS = {
  closest: { en: "Closest to what you liked", hi: "आपकी पसंद के सबसे क़रीब" },
  calmer: { en: "Calmer and simpler", hi: "शांत और सादा" },
  bolder: { en: "Bolder and brighter", hi: "ज़्यादा चटक और खुला" },
};

/** Simple string hash, so the layout families rotate between businesses instead of always A/B/C. */
export function seedOf(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export function planVersions(brief: StyleBrief | undefined, profile: BusinessProfile, seed: string): [VersionPlan, VersionPlan, VersionPlan] {
  const lang = profile.siteLanguage ?? profile.language;
  const base = resolveTraits(brief, profile.categoryKey);
  const offset = seedOf(seed) % 3;
  const layout = (i: number) => LAYOUTS[(i + offset) % 3];

  // Versions 2 and 3: one per split axis, then calmer/bolder twists.
  const twists: { kind: VersionPlan["kind"]; traits: FullTraits; label: Record<Lang, string> }[] = [];
  for (const d of brief?.differences ?? []) {
    const current = base[d.axis] as string;
    const other = d.values.find((v) => v !== current) ?? FLIP[d.axis](current);
    const traits = { ...base, [d.axis]: other } as FullTraits;
    const word = describeBrief({ shared: { palette: [], vibeWords: [], [d.axis]: other }, differences: [], sources: 0 }, "en")[0]?.label ?? other;
    const wordHi = describeBrief({ shared: { palette: [], vibeWords: [], [d.axis]: other }, differences: [], sources: 0 }, "hi")[0]?.label ?? other;
    twists.push({ kind: "axis", traits, label: { en: `Also liked: ${word.toLowerCase()}`, hi: `आपकी दूसरी पसंद: ${wordHi}` } });
  }
  twists.push({
    kind: "calmer",
    traits: { ...base, density: "airy", ornament: "none", shapes: base.shapes === "sharp" ? "sharp" : "soft", colourMood: base.colourMood === "vibrant" ? "warm" : base.colourMood },
    label: LABELS.calmer,
  });
  twists.push({
    kind: "bolder",
    traits: { ...base, ornament: base.ornament === "none" ? "subtle" : "rich", colourMood: "vibrant", headingMood: "display", density: "balanced" },
    label: LABELS.bolder,
  });

  const v1: VersionPlan = { index: 0, kind: "closest", label: LABELS.closest, traits: base, theme: themeFromTraits(base, lang, 0, "Version 1"), layout: layout(0) };
  const [t2, t3] = twists;
  return [
    v1,
    { index: 1, kind: t2.kind, label: t2.label, traits: t2.traits, theme: themeFromTraits(t2.traits, lang, 1, "Version 2"), layout: layout(1) },
    { index: 2, kind: t3.kind, label: t3.label, traits: t3.traits, theme: themeFromTraits(t3.traits, lang, 2, "Version 3"), layout: layout(2) },
  ];
}
