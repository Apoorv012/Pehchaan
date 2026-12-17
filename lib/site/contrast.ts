import type { Theme } from "./schema";

/**
 * WCAG contrast for AI-picked palettes. The model chooses colours for mood; code makes sure
 * every text/background pair the sections use is readable, nudging the text colour until it passes.
 */

type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
}

export const rgbToHex = (c: RGB) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`.toUpperCase();

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

const mix = (a: string, b: string, t: number) => {
  const [x, y] = [hexToRgb(a), hexToRgb(b)];
  return rgbToHex(x.map((v, i) => v + (y[i] - v) * t) as RGB);
};

export const isDark = (hex: string) => luminance(hex) < 0.18;

/** Move `fg` towards black or white (whichever the background needs) until it reaches `min` contrast on every bg. */
export function ensureReadable(fg: string, bgs: string[], min = 4.5): string {
  if (bgs.every((bg) => contrast(fg, bg) >= min)) return fg.toUpperCase();
  const target = isDark(bgs[0]) ? "#FFFFFF" : "#000000";
  for (let t = 0.1; t <= 1.0001; t += 0.1) {
    const c = mix(fg, target, t);
    if (bgs.every((bg) => contrast(c, bg) >= min)) return c;
  }
  return target;
}

/** Fix a theme in place of trusting it: body text, muted text, buttons and accents all readable. */
export function ensureContrast(theme: Theme): Theme {
  const p = { ...theme.palette };
  const bgs = [p.bg, p.surface];
  p.text = ensureReadable(p.text, bgs, 7); // body copy: AAA where we can
  p.muted = ensureReadable(p.muted, bgs, 4.5);
  // Button label: pick whichever of the given colour / white / near-black reads best on the primary.
  const candidates = [p.primaryText, "#FFFFFF", "#111111"];
  p.primaryText = candidates.reduce((best, c) => (contrast(c, p.primary) > contrast(best, p.primary) + 0.01 ? c : best), candidates[0]).toUpperCase();
  if (contrast(p.primaryText, p.primary) < 4.5) p.primary = ensureReadable(p.primary, [p.primaryText], 4.5);
  // Primary is also used for headings/links on the page background.
  if (contrast(p.primary, p.bg) < 3) p.primary = ensureReadable(p.primary, [p.bg], 3);
  if (contrast(p.primaryText, p.primary) < 4.5) p.primaryText = contrast("#FFFFFF", p.primary) > contrast("#111111", p.primary) ? "#FFFFFF" : "#111111";
  if (contrast(p.accent, p.bg) < 3) p.accent = ensureReadable(p.accent, [p.bg], 3);
  return { ...theme, palette: p };
}
