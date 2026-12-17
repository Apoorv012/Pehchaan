import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SectionView, SiteRenderer } from "@/components/SiteRenderer";
import { emptyProfile, type BusinessProfile } from "@/lib/profile/schema";
import { LAYOUTS, type Section, type SiteDoc } from "@/lib/site/schema";
import { seedProfile } from "@/seed/profile";
import { seedSiteDocs, seedTraditional } from "@/seed/sitedocs";

/** Text as it appears in HTML markup. */
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const html = (doc: SiteDoc, profile: BusinessProfile = seedProfile) => renderToStaticMarkup(<SiteRenderer doc={doc} profile={profile} />);

/** One sample section of every type, taken from the seed versions. */
const samples: Section[] = (() => {
  const byType = new Map<string, Section>();
  for (const d of seedSiteDocs) for (const s of d.sections) if (!byType.has(s.type)) byType.set(s.type, s);
  return [...byType.values()];
})();

describe("every section type renders in every layout", () => {
  const cases = samples.flatMap((s) => LAYOUTS.map((layout) => [s.type, layout, { ...s, layout } as Section] as const));

  it("covers all 8 section types", () => {
    expect(new Set(samples.map((s) => s.type))).toEqual(new Set(["hero", "about", "offerings", "features", "gallery", "testimonials", "visit", "footer"]));
  });

  it.each(cases)("%s / layout %s", (_type, layout, section) => {
    for (const doc of seedSiteDocs) {
      const out = renderToStaticMarkup(<SectionView section={section} profile={seedProfile} theme={doc.theme} />);
      expect(out).toContain(`data-layout="${layout}"`);
      expect(out.length).toBeGreaterThan(100);
    }
  });

  it.each(cases)("%s / layout %s survives an empty profile", (_type, _layout, section) => {
    expect(() => renderToStaticMarkup(<SectionView section={section} profile={emptyProfile()} theme={seedTraditional.theme} />)).not.toThrow();
  });
});

describe("full sites", () => {
  it.each(seedSiteDocs.map((d) => [d.direction, d] as const))("%s renders every section it lists", (_, doc) => {
    const out = html(doc);
    for (const s of doc.sections) expect(out).toContain(`data-section="${s.type}"`);
  });

  it("applies the theme as CSS variables on the wrapper", () => {
    expect(html(seedTraditional)).toMatch(/class="site\s*"[^>]*style="[^"]*--primary:#8C1C13/);
  });

  it("never renders a script tag", () => {
    for (const d of seedSiteDocs) expect(html(d)).not.toMatch(/<script/i);
  });
});

describe("hard facts come from the profile, not the AI's copy", () => {
  it("shows every offering's name and price", () => {
    const out = html(seedTraditional);
    for (const o of seedProfile.offerings) {
      expect(out).toContain(esc(o.name));
      if (o.price) expect(out).toContain(esc(o.price));
    }
  });

  it("a price change in the profile shows up on the site with no change to the SiteDoc", () => {
    const edited = { ...seedProfile, offerings: seedProfile.offerings.map((o) => (o.id === "o1" ? { ...o, price: "₹900/kg" } : o)) };
    const out = html(seedTraditional, edited);
    expect(out).toContain("₹900/kg");
    expect(out).not.toContain("₹1,100/kg");
  });

  it("an hours change shows up on the site", () => {
    const edited = { ...seedProfile, hours: { ...seedProfile.hours!, sun: { closed: true } } };
    const visit = html(seedTraditional, edited).split('data-section="visit"')[1];
    expect(visit).toMatch(/Sunday<\/dt><dd[^>]*>Closed/);
  });

  it("a phone change updates the call and WhatsApp links", () => {
    const out = html(seedTraditional, { ...seedProfile, phone: "+91 77777 12345", whatsapp: "+91 77777 12345" });
    expect(out).toContain('href="tel:+917777712345"');
    expect(out).toContain("https://wa.me/917777712345");
    expect(out).not.toContain("9829000000");
  });

  it("a renamed business shows its new name", () => {
    expect(html(seedTraditional, { ...seedProfile, name: "Meera Mithai Bhandar" })).toContain("Meera Mithai Bhandar");
  });

  it("testimonials are hidden when the owner gave none", () => {
    const out = html(seedTraditional, { ...seedProfile, testimonials: [] });
    expect(out).not.toContain("What families say");
  });
});
