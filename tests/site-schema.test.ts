import { describe, expect, it } from "vitest";
import { FONT_KEYS, SECTION_ORDER, SectionSchema, SiteDocSchema, type SiteDoc } from "@/lib/site/schema";
import { seedProfile } from "@/seed/profile";
import { seedFestive, seedModern, seedSiteDocs, seedTraditional } from "@/seed/sitedocs";

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

describe("SiteDocSchema", () => {
  it.each(seedSiteDocs.map((d) => [d.direction, d] as const))("accepts the seed version %s", (_, doc) => {
    const r = SiteDocSchema.safeParse(doc);
    expect(r.success, r.success ? "" : JSON.stringify(r.error.issues)).toBe(true);
  });

  it("rejects a colour that isn't a 6-digit hex", () => {
    const doc = clone(seedTraditional);
    doc.theme.palette.primary = "red";
    expect(SiteDocSchema.safeParse(doc).success).toBe(false);
  });

  it("rejects a font outside the allowed set", () => {
    const doc = clone(seedTraditional) as unknown as { theme: { fonts: { heading: string } } };
    doc.theme.fonts.heading = "comic-sans";
    expect(SiteDocSchema.safeParse(doc).success).toBe(false);
  });

  it("rejects an unknown section type", () => {
    expect(SectionSchema.safeParse({ id: "x", type: "pricing-table", layout: "A", content: {} }).success).toBe(false);
  });

  it("rejects a layout that has no component", () => {
    expect(SectionSchema.safeParse({ id: "f", type: "footer", layout: "D", content: { tagline: "hi" } }).success).toBe(false);
  });

  it("rejects raw HTML smuggled in as an extra field", () => {
    // Unknown keys are stripped, so HTML can never reach the renderer through the schema.
    const parsed = SectionSchema.parse({ id: "f", type: "footer", layout: "A", content: { tagline: "hi", html: "<script>x</script>" } });
    expect(parsed.content).toEqual({ tagline: "hi" });
  });

  it("caps feature items at 6 and about highlights at 4", () => {
    const item = { title: "t", text: "x" };
    expect(SectionSchema.safeParse({ id: "f", type: "features", layout: "A", content: { heading: "h", items: Array(7).fill(item) } }).success).toBe(false);
    expect(SectionSchema.safeParse({ id: "a", type: "about", layout: "A", content: { heading: "h", body: "b", highlights: ["1", "2", "3", "4", "5"] } }).success).toBe(false);
  });

  it("only lists fonts the font loader provides", () => {
    expect(FONT_KEYS).toHaveLength(9);
  });
});

describe("seed versions", () => {
  const offeringIds = new Set(seedProfile.offerings.map((o) => o.id));

  it.each(seedSiteDocs.map((d) => [d.direction, d] as const))("%s: descriptions only describe offerings that exist in the profile", (_, doc) => {
    for (const s of doc.sections) {
      if (s.type !== "offerings") continue;
      for (const id of Object.keys(s.content.descriptions)) expect(offeringIds.has(id), `unknown offering id ${id}`).toBe(true);
    }
  });

  it.each(seedSiteDocs.map((d) => [d.direction, d] as const))("%s: section ids are unique and follow the standard order", (_, doc) => {
    const ids = doc.sections.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const order = doc.sections.map((s) => SECTION_ORDER.indexOf(s.type));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it.each(seedSiteDocs.map((d) => [d.direction, d] as const))("%s: starts with a hero and ends with a footer", (_, doc) => {
    expect(doc.sections[0].type).toBe("hero");
    expect(doc.sections.at(-1)?.type).toBe("footer");
  });

  it("the three versions are genuinely different", () => {
    const docs: SiteDoc[] = [seedTraditional, seedModern, seedFestive];
    const distinct = (f: (d: SiteDoc) => string) => new Set(docs.map(f)).size;
    expect(distinct((d) => d.direction)).toBe(3);
    expect(distinct((d) => d.theme.palette.primary)).toBe(3);
    expect(distinct((d) => d.theme.fonts.heading)).toBe(3);
    expect(distinct((d) => d.sections.find((s) => s.type === "hero")!.layout)).toBe(3);
  });

  it("each version uses at most 3 fonts", () => {
    for (const d of seedSiteDocs) {
      const fonts = new Set([d.theme.fonts.heading, d.theme.fonts.body, d.theme.fonts.accent].filter(Boolean));
      expect(fonts.size).toBeLessThanOrEqual(3);
    }
  });
});
