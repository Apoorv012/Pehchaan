import { describe, expect, it } from "vitest";
import { seedProfile } from "@/seed/profile";
import { emptyProfile } from "@/lib/profile/schema";
import { alternatives, assemble, currentPick } from "@/lib/site/assemble";
import { contrast, ensureContrast, ensureReadable } from "@/lib/site/contrast";
import { keepPlannedColours, planVersions, resolveTraits, themeFromTraits } from "@/lib/site/directions";
import { SiteDocSchema } from "@/lib/site/schema";
import { sectionTypes, templateDoc } from "@/lib/site/template";
import { tokeniseDoc, unresolvedTokens } from "@/lib/site/tokens";
import { seedFestive, seedModern, seedTraditional } from "@/seed/sitedocs";
import { applyRemovals, buildBrief, describeBrief, mergePalettes, type Traits } from "@/lib/style/brief";

const trait = (o: Partial<Traits>): Traits => ({
  palette: ["#FFF6E9", "#8A1C1C"],
  lightOrDark: "light",
  headingMood: "serif",
  shapes: "soft",
  density: "balanced",
  ornament: "subtle",
  colourMood: "warm",
  vibeWords: ["traditional"],
  ...o,
});

describe("style brief", () => {
  it("what likes agree on becomes shared; real splits become difference axes", () => {
    const b = buildBrief([trait({}), trait({ lightOrDark: "dark" }), trait({}), trait({ lightOrDark: "dark", headingMood: "sans" })]);
    expect(b.shared.headingMood).toBe("serif");
    expect(b.differences).toEqual([{ axis: "lightOrDark", values: ["light", "dark"] }]);
    expect(b.sources).toBe(4);
  });

  it("one odd like out is not a split", () => {
    const b = buildBrief([trait({}), trait({}), trait({ ornament: "rich" })]);
    expect(b.shared.ornament).toBe("subtle");
    expect(b.differences).toEqual([]);
  });

  it("palettes merge near-duplicates and keep the most liked first", () => {
    expect(mergePalettes([["#8A1C1C", "#FFFFFF"], ["#8B1D1D", "#123456"], ["#ff0000"]])).toEqual(["#8A1C1C", "#FF0000", "#FFFFFF", "#123456"]);
    expect(mergePalettes([["not a colour", "#abc"]])).toEqual([]);
  });

  it("vibe words are counted across likes", () => {
    const b = buildBrief([trait({ vibeWords: ["Festive", "warm"] }), trait({ vibeWords: ["festive"] })]);
    expect(b.shared.vibeWords[0]).toBe("festive");
  });

  it("plain-words chips in both languages, and × removes a trait", () => {
    const b = buildBrief([trait({}), trait({})], "maroon and gold");
    const en = describeBrief(b, "en").map((c) => c.label);
    expect(en).toContain("Classic headings");
    expect(describeBrief(b, "hi").map((c) => c.label)).toContain("क्लासिक हेडिंग");
    const without = applyRemovals(b, ["headingMood", "palette"]);
    expect(without.shared.headingMood).toBeUndefined();
    expect(without.shared.palette).toEqual([]);
    expect(without.description).toBe("maroon and gold");
  });
});

describe("contrast", () => {
  it("fixes unreadable text and button labels", () => {
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21);
    const fixed = ensureContrast({ ...seedModern.theme, palette: { ...seedModern.theme.palette, text: "#DDDDDD", muted: "#EEEEEE", primaryText: "#E07A1F" } });
    expect(contrast(fixed.palette.text, fixed.palette.bg)).toBeGreaterThanOrEqual(7);
    expect(contrast(fixed.palette.muted, fixed.palette.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(fixed.palette.primaryText, fixed.palette.primary)).toBeGreaterThanOrEqual(4.5);
  });

  it("works on dark themes too", () => {
    const fixed = ensureContrast({ ...seedFestive.theme, palette: { ...seedFestive.theme.palette, text: "#3D1230" } });
    expect(contrast(fixed.palette.text, fixed.palette.bg)).toBeGreaterThanOrEqual(7);
    expect(ensureReadable("#777777", ["#777777"])).not.toBe("#777777");
  });
});

describe("3 versions plan", () => {
  it("v1 follows the shared traits; v2/v3 move along the axes the owner was split on", () => {
    const brief = buildBrief([trait({}), trait({ lightOrDark: "dark" }), trait({}), trait({ lightOrDark: "dark", headingMood: "sans", density: "airy" }), trait({ density: "airy" })]);
    const [v1, v2, v3] = planVersions(brief, seedProfile, "x");
    expect(v1.kind).toBe("closest");
    expect(v2.kind).toBe("axis");
    expect(v2.traits.lightOrDark).not.toBe(v1.traits.lightOrDark);
    expect(v3.kind).toBe("axis");
    expect(new Set([v1.layout, v2.layout, v3.layout]).size).toBe(3);
  });

  it("with full agreement: a calmer and a bolder take", () => {
    const [, v2, v3] = planVersions(buildBrief([trait({}), trait({})]), seedProfile, "x");
    expect([v2.kind, v3.kind]).toEqual(["calmer", "bolder"]);
    expect(v2.traits.ornament).toBe("none");
    expect(v3.traits.headingMood).toBe("display");
  });

  it("bolder gets a stronger, different brand colour; calmer a softer one", () => {
    const sat = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      return (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(r, g, b);
    };
    // A muted liked palette, all likes agreeing: v2 calmer, v3 bolder.
    const brief = buildBrief([trait({ palette: ["#FBF6EE", "#B5651D", "#C9A27E"] }), trait({ palette: ["#FBF6EE", "#B5651D", "#C9A27E"] })]);
    const [v1, v2, v3] = planVersions(brief, seedProfile, "x");
    expect(v3.theme.palette.primary).not.toBe(v1.theme.palette.primary);
    expect(sat(v3.theme.palette.primary)).toBeGreaterThan(sat(v1.theme.palette.primary));
    expect(sat(v2.theme.palette.primary)).toBeLessThan(sat(v1.theme.palette.primary));
  });

  it("no brief at all: category defaults", () => {
    expect(resolveTraits(undefined, "clinic").colourMood).toBe("cool");
    expect(planVersions(undefined, { ...seedProfile, categoryKey: "salon" }, "y")[0].traits.shapes).toBe("round");
  });

  it("themes are readable, use liked colours, and Hindi sites get Devanagari fonts", () => {
    const t = themeFromTraits({ ...resolveTraits(undefined, "sweets_bakery"), palette: ["#FFF6E9", "#8A1C1C", "#D4A017"] }, "en", 0, "x");
    expect(t.palette.bg).toBe("#FFF6E9");
    expect(t.palette.primary).toBe("#8A1C1C");
    expect(contrast(t.palette.primaryText, t.palette.primary)).toBeGreaterThanOrEqual(4.5);
    const hi = themeFromTraits(resolveTraits(undefined, "sweets_bakery"), "hi", 1, "x");
    expect(["rozha", "yatra", "poppins", "mukta"]).toContain(hi.fonts.heading);
    expect(["rozha", "yatra", "poppins", "mukta"]).toContain(hi.fonts.body);
  });

  it("a near-black liked colour is never the brand colour", () => {
    const t = themeFromTraits({ ...resolveTraits(undefined, "sweets_bakery"), palette: ["#FFF6E9", "#1B0F0A", "#8A1C1C"] }, "en", 0, "x");
    expect(t.palette.primary).toBe("#8A1C1C");
  });
});

describe("template fallback", () => {
  const plans = planVersions(undefined, seedProfile, "z");

  it("is a valid site, only uses facts we have, and every placeholder resolves", () => {
    for (const plan of plans) {
      const doc = templateDoc(seedProfile, plan);
      expect(SiteDocSchema.safeParse(doc).success).toBe(true);
      expect(tokeniseDoc(doc, seedProfile).flags).toEqual([]);
      for (const s of doc.sections) expect(unresolvedTokens(JSON.stringify(s.content), seedProfile)).toEqual([]);
    }
  });

  it("versions get different headlines", () => {
    const heads = plans.map((p) => (templateDoc(seedProfile, p).sections[0].content as { headline: string }).headline);
    expect(new Set(heads).size).toBe(3);
  });

  it("a nearly empty profile still gives a sensible site without broken placeholders", () => {
    const p = { ...emptyProfile("hi"), name: "Gupta Tailors", categoryKey: "clothing" as const };
    expect(sectionTypes(p)).toEqual(["hero", "about", "visit", "footer"]);
    const doc = templateDoc(p, planVersions(undefined, p, "q")[0]);
    expect(SiteDocSchema.safeParse(doc).success).toBe(true);
    expect(tokeniseDoc(doc, p).flags).toEqual([]);
    expect(JSON.stringify(doc)).toMatch(/[ऀ-ॿ]/); // Hindi copy
  });
});

describe("pick and merge", () => {
  const versions = [seedTraditional, seedModern, seedFestive];

  it("starts as the base version with its theme", () => {
    const doc = assemble(versions, { base: 1 })!;
    expect(doc.theme).toEqual(seedModern.theme);
    expect(doc.sections.map((s) => s.layout)).toEqual(seedModern.sections.map((s) => s.layout));
  });

  it("swaps one part's words and layout, takes colours from another, hides a part", () => {
    const doc = assemble(versions, { base: 0, theme: 2, sections: { hero: { from: 1, layout: "C" }, testimonials: { from: 0, layout: "A", hidden: true } } })!;
    expect(doc.theme).toEqual(seedFestive.theme);
    const hero = doc.sections.find((s) => s.type === "hero")!;
    expect(hero.layout).toBe("C");
    expect(hero.content).toEqual(seedModern.sections.find((s) => s.type === "hero")!.content);
    expect(doc.sections.some((s) => s.type === "testimonials")).toBe(false);
    expect(doc.sections.find((s) => s.type === "about")!.content).toEqual(seedTraditional.sections.find((s) => s.type === "about")!.content);
  });

  it("lists every alternative for a part; footer has two layouts", () => {
    expect(alternatives(versions, "hero")).toHaveLength(9);
    expect(alternatives(versions, "footer")).toHaveLength(6);
    expect(currentPick(versions, { base: 2 }, "hero")).toEqual({ from: 2, layout: seedFestive.sections[0].layout });
  });

  it("nothing to assemble without versions", () => {
    expect(assemble([], { base: 0 })).toBeNull();
  });
});

describe("AI colour refinements", () => {
  const planned = { bg: "#FDFBF7", surface: "#F6EFE6", text: "#1C1714", muted: "#6B625C", primary: "#A88115", primaryText: "#FFFFFF", accent: "#D23D2B" };

  it("keeps a nearby shade, rejects a swap to another colour family", () => {
    const out = keepPlannedColours(planned, { ...planned, primary: "#B8901A", accent: "#A88115" });
    expect(out.primary).toBe("#B8901A");
    expect(out.accent).toBe("#D23D2B");
    expect(keepPlannedColours(planned, { ...planned, primary: "#D23D2B" }).primary).toBe("#A88115");
  });

  it("never flips a light background to dark, and ignores junk", () => {
    const out = keepPlannedColours(planned, { bg: "#111111", text: "#000000", primary: "red" });
    expect(out.bg).toBe(planned.bg);
    expect(out.text).toBe("#000000");
    expect(out.primary).toBe(planned.primary);
  });
});

describe("Hindi chips", () => {
  it("feeling words are shown in Hindi, unknown ones stay as they are", () => {
    const b = buildBrief([trait({ vibeWords: ["festive", "zesty"] }), trait({ vibeWords: ["festive", "zesty"] })]);
    const labels = describeBrief(b, "hi").map((c) => c.label);
    expect(labels).toContain("त्योहार जैसा");
    expect(labels).toContain("zesty");
    expect(describeBrief(b, "en").map((c) => c.label)).toContain("festive");
  });
});
