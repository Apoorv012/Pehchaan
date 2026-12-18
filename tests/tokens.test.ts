import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { SiteRenderer } from "@/components/SiteRenderer";
import { yearsInBusiness, type BusinessProfile } from "@/lib/profile/schema";
import type { SiteDoc } from "@/lib/site/schema";
import { listTokens, resolveDoc, resolveText, tokeniseDoc, tokeniseText, unresolvedTokens } from "@/lib/site/tokens";
import { seedProfile } from "@/seed/profile";
import { seedSiteDocs, seedTraditional } from "@/seed/sitedocs";

const NOW = new Date("2026-12-16T12:00:00Z");
const p: BusinessProfile = seedProfile;

describe("yearsInBusiness", () => {
  it("derives years from the year they started", () => {
    expect(yearsInBusiness(p, NOW)).toBe(39);
    expect(yearsInBusiness(p, new Date("2027-01-02"))).toBe(40);
  });
  it("falls back to a plain count when no year was given", () => {
    expect(yearsInBusiness({ ...p, since: undefined, yearsRunning: 12 }, NOW)).toBe(12);
  });
});

describe("resolveText", () => {
  it("fills simple placeholders", () => {
    expect(resolveText("{{name}}, {{city}}, since {{since}} ({{yearsRunning}} years)", p, NOW)).toBe("Meera Sweets, Jaipur, since 1987 (39 years)");
  });

  it("fills offering names and prices by id", () => {
    expect(resolveText("Try our {{offering:o1}} at {{price:o1}}", p, NOW)).toBe("Try our Kaju Katli at ₹1,100/kg");
  });

  it("tolerates spaces inside the braces", () => {
    expect(resolveText("{{ name }}", p, NOW)).toBe("Meera Sweets");
  });

  it("leaves text without placeholders untouched", () => {
    const s = "Made fresh every morning.";
    expect(resolveText(s, p, NOW)).toBe(s);
  });

  it("drops unknown or missing placeholders and tidies spaces", () => {
    expect(resolveText("Hello {{nope}} there {{offering:o99}}", p, NOW)).toBe("Hello there");
  });

  it("hides the owner's name when they asked to", () => {
    expect(resolveText("Run by {{ownerName}}", { ...p, showOwnerName: false }, NOW)).toBe("Run by");
    expect(unresolvedTokens("Run by {{ownerName}}", { ...p, showOwnerName: false }, NOW)).toEqual(["{{ownerName}}"]);
  });

  it("lists tokens with their arguments", () => {
    expect(listTokens("{{price:o2}} and {{name}}")).toEqual([
      { raw: "{{price:o2}}", key: "price", arg: "o2" },
      { raw: "{{name}}", key: "name", arg: undefined },
    ]);
  });
});

describe("resolveDoc", () => {
  it("fills copy but never touches ids, layouts or theme", () => {
    const out = resolveDoc(seedTraditional, p, NOW);
    expect(out.theme).toEqual(seedTraditional.theme);
    expect(out.sections.map((s) => [s.id, s.type, s.layout])).toEqual(seedTraditional.sections.map((s) => [s.id, s.type, s.layout]));
    expect(JSON.stringify(out.sections)).not.toContain("{{");
  });

  it("fills placeholders inside records (offering descriptions)", () => {
    const out = resolveDoc(seedTraditional, p, NOW);
    const offerings = out.sections.find((s) => s.type === "offerings");
    expect(offerings?.type === "offerings" && offerings.content.descriptions.o2).toContain("Ghevar");
  });
});

describe("tokeniseText (fact check)", () => {
  const tok = (s: string, prof: BusinessProfile = p) => tokeniseText(s, prof, "x", NOW);

  it("turns literal profile facts into placeholders", () => {
    expect(tok("Meera Sweets in Jaipur, since 1987").text).toBe("{{name}} in {{city}}, since {{since}}");
  });

  it("turns years in business into a placeholder only when it means years", () => {
    expect(tok("39 years of mithai").text).toBe("{{yearsRunning}} years of mithai");
    expect(tok("39+ saal se").text).toBe("{{yearsRunning}}+ saal se");
    expect(tok("39 boxes").flags.map((f) => f.issue)).toEqual(["unknown-number"]);
  });

  it("converts a known price and flags an invented one", () => {
    expect(tok("Kaju katli at ₹1,100/kg").text).toBe("{{offering:o1}} at {{price:o1}}");
    const r = tok("Ladoo now only ₹299!");
    expect(r.flags).toEqual([expect.objectContaining({ match: "₹299", issue: "unknown-price" })]);
  });

  it("recognises Rs and INR amounts but not words ending in 'rs'", () => {
    expect(tok("Only Rs. 250").flags.map((f) => f.issue)).toEqual(["unknown-price"]);
    expect(tok("INR 90 off").flags.map((f) => f.issue)).toEqual(["unknown-price"]);
    expect(tok("Your names, your colours, our years.").flags).toEqual([]);
  });

  it("matches the longest offering name first", () => {
    const prof = { ...p, offerings: [{ id: "a", name: "Ladoo" }, { id: "b", name: "Motichoor Ladoo" }] };
    expect(tok("Fresh Motichoor Ladoo and plain Ladoo", prof).text).toBe("Fresh {{offering:b}} and plain {{offering:a}}");
  });

  it("does not match inside other words", () => {
    const prof = { ...p, offerings: [{ id: "a", name: "Tea" }] };
    expect(tok("Our team serves Tea", prof).text).toBe("Our team serves {{offering:a}}");
  });

  it("works with Hindi text", () => {
    const prof = { ...p, city: "जयपुर" };
    expect(tok("जयपुर की मिठाई, 1987 से", prof).text).toBe("{{city}} की मिठाई, {{since}} से");
  });

  it("turns the owner's phone into a placeholder and flags someone else's", () => {
    expect(tok("Call 98290 00000 today").text).toBe("Call {{phone}} today");
    expect(tok("Call +91 98290 00000").text).toBe("Call {{phone}}");
    expect(tok("Call 99999 12345").flags.map((f) => f.issue)).toEqual(["unknown-phone"]);
  });

  it("allows numbers the owner said themselves", () => {
    expect(tok("Delivery within 5 km").flags).toEqual([]); // "within 5 km" is in their services
    expect(tok("Delivery within 7 km").flags.map((f) => f.match)).toEqual(["7"]);
  });

  it("never rewrites inside an existing placeholder", () => {
    expect(tok("{{name}} since {{since}}").text).toBe("{{name}} since {{since}}");
  });

  it("flags the owner's name when they hid it, and unknown placeholders", () => {
    const hidden = { ...p, showOwnerName: false };
    expect(tok("Run by {{ownerName}}", hidden).flags.map((f) => f.issue)).toEqual(["hidden-owner"]);
    expect(tok("Run by Rakesh Khandelwal", hidden).text).toBe("Run by Rakesh Khandelwal"); // not tokenised when hidden
    expect(tok("See {{offering:zz}}").flags.map((f) => f.issue)).toEqual(["unknown-token"]);
  });
});

describe("tokeniseDoc", () => {
  it("leaves the seed versions unchanged and unflagged (they are already tokenised)", () => {
    for (const d of seedSiteDocs) {
      const r = tokeniseDoc(d, p, NOW);
      expect(r.flags).toEqual([]);
      expect(r.doc).toEqual(d);
    }
  });

  it("reports the path of each flag", () => {
    const doc: SiteDoc = JSON.parse(JSON.stringify(seedTraditional));
    const hero = doc.sections[0];
    if (hero.type === "hero") hero.content.subheadline = "Now ₹99 only";
    expect(tokeniseDoc(doc, p, NOW).flags).toEqual([expect.objectContaining({ path: "hero.subheadline", issue: "unknown-price" })]);
  });

  it("every placeholder in every seed version resolves", () => {
    for (const d of seedSiteDocs) for (const s of d.sections) expect(unresolvedTokens(JSON.stringify(s.content), p, NOW)).toEqual([]);
  });
});

describe("profile edits flow into the copy", () => {
  const html = (prof: BusinessProfile) => renderToStaticMarkup(createElement(SiteRenderer, { doc: seedTraditional, profile: prof }));

  it("a new start year changes every sentence that mentions it", () => {
    const out = html({ ...p, since: 2001 });
    expect(out).toContain("since 2001");
    expect(out).not.toContain("1987");
  });

  it("renaming a product renames it in the copy too", () => {
    const out = html({ ...p, offerings: p.offerings.map((o) => (o.id === "o2" ? { ...o, name: "Malai Ghevar", note: undefined } : o)) });
    expect(out).toContain("Crisp honeycomb Malai Ghevar");
  });

  it("no raw placeholder ever reaches the page", () => {
    expect(html(p)).not.toContain("{{");
  });
});

describe("repairYearsToken ({{yearsRunning}} misused for other counts)", () => {
  const owner = { ...p, story: "first i worked under my mentor, now i have 3 shops" };
  it("puts back the owner's own count for that noun", () => {
    expect(resolveText("Serving {{city}} across our {{yearsRunning}} shops.", owner, NOW)).toContain("across our 3 shops");
    expect(tokeniseText("Now I have {{yearsRunning}} shops", owner, "", NOW).text).toBe("Now I have 3 shops");
  });
  it("drops the number when the owner never gave one", () => {
    expect(resolveText("across our {{yearsRunning}} branches", owner, NOW)).toBe("across our branches");
  });
  it("leaves the real use alone", () => {
    expect(resolveText("{{yearsRunning}} years of trust", owner, NOW)).toBe("39 years of trust");
    expect(resolveText("{{yearsRunning}}+ saal se", owner, NOW)).toBe("39+ saal se");
  });
});
