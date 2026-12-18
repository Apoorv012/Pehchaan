import { describe, expect, it, vi } from "vitest";
import { seedProfile } from "@/seed/profile";
import { seedTraditional } from "@/seed/sitedocs";

vi.mock("server-only", () => ({}));
const { applyImprovement, ImproveSchema, improvePrompt } = await import("@/lib/site/improve");

const p = seedProfile;
const doc = seedTraditional;
const now = new Date("2026-12-18T10:00:00Z");
const hero = doc.sections.find((s) => s.type === "hero")!;
const about = doc.sections.find((s) => s.type === "about")!;
const raw = (x: object) => ImproveSchema.parse({ reply: "Done", ...x });

describe("AI change box: the model proposes, code decides", () => {
  it("applies a valid content change and turns facts back into placeholders", () => {
    const content = { ...hero.content, headline: `Diwali sweets from ${p.name}` };
    const r = applyImprovement(doc, raw({ sections: [{ id: hero.id, contentJson: JSON.stringify(content) }] }), p, null, now);
    expect(r.changed).toEqual([hero.id]);
    const h = r.doc.sections.find((s) => s.id === hero.id)!;
    expect(h.type === "hero" && h.content.headline).toBe("Diwali sweets from {{name}}");
  });

  it("drops content that doesn't fit the section's shape, and junk JSON", () => {
    const r = applyImprovement(doc, raw({ sections: [{ id: hero.id, contentJson: JSON.stringify({ title: "x" }) }, { id: about.id, contentJson: "{not json" }] }), p, null, now);
    expect(r.changed).toEqual([]);
    expect(r.rejected).toEqual([hero.id, about.id]);
  });

  it("changes layouts and hides sections, but keeps footer off layout C", () => {
    const footer = doc.sections.find((s) => s.type === "footer")!;
    const r = applyImprovement(doc, raw({ sections: [{ id: about.id, layout: "B", hidden: true }, { id: footer.id, layout: "C" }] }), p, null, now);
    const a = r.doc.sections.find((s) => s.id === about.id)!;
    expect([a.layout, a.hidden]).toEqual(["B", true]);
    expect(r.doc.sections.find((s) => s.id === footer.id)!.layout).toBe("A");
  });

  it("asked about one part, it leaves the others alone", () => {
    const r = applyImprovement(doc, raw({ sections: [{ id: hero.id, layout: "C" }, { id: about.id, layout: "C" }], theme: { radius: "none" } }), p, hero.id, now);
    expect(r.changed).toEqual([hero.id]);
    expect(r.rejected).toContain(about.id);
    expect(r.doc.theme.radius).toBe(doc.theme.radius);
  });

  it("adds a missing section in the usual order, never a second hero", () => {
    const without = { ...doc, sections: doc.sections.filter((s) => s.type !== "testimonials") };
    const r = applyImprovement(
      without,
      raw({ sections: [{ id: "testimonials", type: "testimonials", contentJson: JSON.stringify({ heading: "What people say" }) }, { id: "hero2", type: "hero", contentJson: JSON.stringify(hero.content) }] }),
      p,
      null,
      now,
    );
    const types = r.doc.sections.map((s) => s.type);
    expect(types.filter((t) => t === "hero")).toHaveLength(1);
    expect(types.indexOf("testimonials")).toBeGreaterThan(types.indexOf("offerings"));
    expect(types.at(-1)).toBe("footer");
  });

  it("keeps theme colours readable after a colour change", () => {
    const r = applyImprovement(doc, raw({ theme: { palette: { bg: "#ffffff", text: "#f5f5f5" }, headingFont: "inter" } }), p, null, now);
    expect(r.changed).toContain("theme");
    expect(r.doc.theme.palette.text).not.toBe("#f5f5f5"); // too faint on white: the contrast check darkened it
    expect(r.doc.theme.fonts.heading).toBe("inter");
  });

  it("sample reviews are returned for the preview, never written into the site", () => {
    const r = applyImprovement(doc, raw({ sampleReviews: [{ quote: "Lovely", author: "A" }] }), p, null, now);
    expect(r.sampleReviews).toHaveLength(1);
    expect(JSON.stringify(r.doc)).not.toContain("Lovely");
  });

  it("the prompt names the part asked about and says not to invent facts", () => {
    const text = improvePrompt(doc, p, "make it festive", hero);
    expect(text).toContain(`id "${hero.id}"`);
    expect(text).toMatch(/Never invent prices/);
  });
});
