import { describe, expect, it } from "vitest";
import type { BusinessProfile } from "@/lib/profile/schema";
import { acceptRewrite, applyCopy, copyEntries, copyIssues, runChecks } from "@/lib/site/checks";
import { contrast } from "@/lib/site/contrast";
import type { SiteDoc } from "@/lib/site/schema";
import { slugCandidates, slugify } from "@/lib/site/slug";
import { seedProfile } from "@/seed/profile";
import { seedTraditional } from "@/seed/sitedocs";

const NOW = new Date("2026-12-16T12:00:00Z");
const p: BusinessProfile = seedProfile;
const doc: SiteDoc = seedTraditional;

const withHero = (d: SiteDoc, patch: Record<string, unknown>): SiteDoc => ({
  ...d,
  sections: d.sections.map((s) => (s.type === "hero" ? ({ ...s, content: { ...s.content, ...patch } } as typeof s) : s)),
});

describe("copy entries", () => {
  it("lists every text with a stable key and leaves button actions out", () => {
    const entries = copyEntries(doc);
    expect(entries.length).toBeGreaterThan(8);
    expect(entries.some((e) => e.key.endsWith("primaryCta.label"))).toBe(true);
    expect(entries.some((e) => e.key.endsWith(".action"))).toBe(false);
  });
  it("puts rewrites back by key and nowhere else", () => {
    const hero = doc.sections.find((s) => s.type === "hero")!;
    const out = applyCopy(doc, new Map([[`${hero.id}.headline`, "New headline"]]));
    const h = out.sections.find((s) => s.type === "hero")!;
    expect(h.type === "hero" && h.content.headline).toBe("New headline");
    expect(out.sections.filter((s) => s.type !== "hero")).toEqual(doc.sections.filter((s) => s.type !== "hero"));
  });
});

describe("copy issues", () => {
  it("finds headlines that are too long and numbers nobody gave", () => {
    const bad = withHero(doc, { headline: "The best sweets in the whole wide world of mithai, served with love and care every single day", subheadline: "Over 5000 happy customers" });
    const issues = copyIssues(bad, p, NOW);
    expect(issues.some((i) => i.issue === "too-long" && i.key.endsWith("headline"))).toBe(true);
    expect(issues.some((i) => i.issue === "unknown-number" && i.detail === "5000")).toBe(true);
  });
  it("the seed site is clean", () => {
    expect(copyIssues(doc, p, NOW)).toEqual([]);
  });
});

describe("accepting AI rewrites", () => {
  const key = "hero.subheadline";
  it("takes a rewrite that keeps to the facts", () => {
    expect(acceptRewrite("Mithai since {{since}}", "Fresh mithai since {{since}}", key, p, NOW)).toBe(true);
  });
  it("refuses invented numbers, unknown placeholders and empty text", () => {
    expect(acceptRewrite("Mithai since {{since}}", "Loved by 10000 families", key, p, NOW)).toBe(false);
    expect(acceptRewrite("Mithai since {{since}}", "Mithai by {{founder}}", key, p, NOW)).toBe(false);
    expect(acceptRewrite("Mithai since {{since}}", "  ", key, p, NOW)).toBe(false);
  });
  it("refuses the owner's name when they asked to hide it", () => {
    expect(acceptRewrite("Mithai since {{since}}", "{{ownerName}}'s mithai", key, { ...p, showOwnerName: false }, NOW)).toBe(false);
  });
});

describe("runChecks", () => {
  it("passes a clean site with every check ok", () => {
    const { items } = runChecks(doc, p, { now: NOW });
    expect(items.map((i) => i.key)).toEqual(["facts", "placeholders", "length", "empty", "buttons", "contrast", "fonts"]);
    expect(items.filter((i) => i.key !== "contrast").every((i) => i.status === "ok")).toBe(true);
  });
  it("hides sections with nothing to show", () => {
    const bare = { ...p, offerings: [], testimonials: [] };
    const { doc: out, items } = runChecks(doc, bare, { now: NOW });
    expect(out.sections.some((s) => s.type === "offerings" || s.type === "testimonials")).toBe(false);
    expect(items.find((i) => i.key === "empty")).toMatchObject({ status: "fixed", count: 2 });
  });
  it("drops placeholders the profile can't fill", () => {
    const d = withHero(doc, { subheadline: "Run by {{ownerName}} since {{since}}." });
    const { doc: out, items } = runChecks(d, { ...p, showOwnerName: false }, { now: NOW });
    const h = out.sections.find((s) => s.type === "hero")!;
    expect(h.type === "hero" && h.content.subheadline).toBe("Run by since {{since}}.");
    expect(items.find((i) => i.key === "placeholders")?.status).toBe("fixed");
  });
  it("points a WhatsApp button somewhere that works when there's no number", () => {
    const d = withHero(doc, { primaryCta: { label: "WhatsApp us", action: "whatsapp" } });
    const { doc: out } = runChecks(d, { ...p, phone: undefined, whatsapp: undefined }, { now: NOW });
    const h = out.sections.find((s) => s.type === "hero")!;
    expect(h.type === "hero" && h.content.primaryCta.action).toBe("offerings");
  });
  it("makes unreadable colours readable", () => {
    const pale = { ...doc, theme: { ...doc.theme, palette: { ...doc.theme.palette, bg: "#FFFFFF", surface: "#FFFFFF", text: "#EEEEEE" } } };
    const { doc: out, items } = runChecks(pale, p, { now: NOW });
    expect(contrast(out.theme.palette.text, "#FFFFFF")).toBeGreaterThanOrEqual(7);
    expect(items.find((i) => i.key === "contrast")?.status).toBe("fixed");
  });
  it("drops an accent font that repeats the heading font", () => {
    const d = { ...doc, theme: { ...doc.theme, fonts: { ...doc.theme.fonts, accent: doc.theme.fonts.heading } } };
    const { doc: out, items } = runChecks(d, p, { now: NOW });
    expect(out.theme.fonts.accent).toBeUndefined();
    expect(items.find((i) => i.key === "fonts")?.status).toBe("fixed");
  });
  it("reports what the AI pass fixed, from the issues before it", () => {
    const { items } = runChecks(doc, p, { now: NOW, before: [{ key: "hero.headline", issue: "too-long", detail: "" }, { key: "x", issue: "unknown-number", detail: "5000" }] });
    expect(items.find((i) => i.key === "length")).toMatchObject({ status: "fixed", count: 1 });
    expect(items.find((i) => i.key === "facts")).toMatchObject({ status: "fixed", count: 1 });
  });
  it("still warns about numbers left over", () => {
    const { items } = runChecks(withHero(doc, { subheadline: "Over 5000 happy customers" }), p, { now: NOW });
    expect(items.find((i) => i.key === "facts")).toMatchObject({ status: "warn", notes: ["5000"] });
  });
});

describe("slugs", () => {
  it("makes readable addresses", () => {
    expect(slugify("Sharma Sweets & Bakers")).toBe("sharma-sweets-and-bakers");
    expect(slugify("  Café Délice!! ")).toBe("cafe-delice");
    expect(slugify("गुप्ता टेलर्स")).toBe("");
  });
  it("falls back to the city for Devanagari names, and always ends with a free one", () => {
    expect(slugCandidates("गुप्ता टेलर्स", "Jaipur", "abc123")[0]).toBe("shop-jaipur");
    const c = slugCandidates("Babli Beauty", "Udaipur", "abc123");
    expect(c.slice(0, 3)).toEqual(["babli-beauty", "babli-beauty-udaipur", "babli-beauty-2"]);
    expect(c.at(-1)).toBe("babli-beauty-abc123");
  });
});
