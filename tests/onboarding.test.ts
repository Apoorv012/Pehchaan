import { describe, expect, it } from "vitest";
import { parseBasics } from "@/lib/onboarding/basics";
import { advance, canOpen, stepPath, VISIBLE_STEPS } from "@/lib/onboarding/steps";
import { normaliseIndianMobile } from "@/lib/profile/phone";
import { en } from "@/lib/i18n/en";
import { hi } from "@/lib/i18n/hi";

describe("normaliseIndianMobile", () => {
  it.each([
    ["9829000000", "+91 98290 00000"],
    ["98290 00000", "+91 98290 00000"],
    ["+91-98290-00000", "+91 98290 00000"],
    ["919829000000", "+91 98290 00000"],
    ["09829000000", "+91 98290 00000"],
    [" 6123456789 ", "+91 61234 56789"],
  ])("%s → %s", (input, out) => expect(normaliseIndianMobile(input)).toBe(out));

  it.each(["12345", "5829000000", "98290000001", "", "abcdefghij", "0141 2345678"])("rejects %s", (input) => {
    expect(normaliseIndianMobile(input)).toBeNull();
  });
});

describe("parseBasics", () => {
  const valid = { name: "  Gupta   Tailors ", categoryKey: "clothing", phone: "098290-12345", whatsappSame: "on", address: "Shop 3, Bapu Bazaar", city: "Jaipur", showOwnerName: "on" };

  it("accepts a valid form and tidies it", () => {
    const r = parseBasics(valid);
    expect(r).toEqual({
      ok: true,
      patch: expect.objectContaining({ name: "Gupta Tailors", categoryKey: "clothing", phone: "+91 98290 12345", whatsapp: "+91 98290 12345", showOwnerName: true }),
    });
  });

  it("reports every missing required field", () => {
    expect(parseBasics({})).toEqual({ ok: false, errors: { name: true, category: true, phone: true, address: true, city: true } });
  });

  it("needs a description when the category is 'other'", () => {
    expect(parseBasics({ ...valid, categoryKey: "other" })).toMatchObject({ ok: false, errors: { category: true } });
    expect(parseBasics({ ...valid, categoryKey: "other", category: "mobile repair" })).toMatchObject({ ok: true, patch: { category: "mobile repair" } });
  });

  it("rejects a category that isn't one of the chips", () => {
    expect(parseBasics({ ...valid, categoryKey: "casino" })).toMatchObject({ ok: false, errors: { category: true } });
  });

  it("a separate WhatsApp number is optional, but must be valid if given", () => {
    const sep = { ...valid, whatsappSame: undefined };
    expect(parseBasics(sep)).toMatchObject({ ok: true, patch: { whatsapp: undefined } });
    expect(parseBasics({ ...sep, whatsapp: "98765 43210" })).toMatchObject({ ok: true, patch: { whatsapp: "+91 98765 43210" } });
    expect(parseBasics({ ...sep, whatsapp: "123" })).toMatchObject({ ok: false, errors: { whatsapp: true } });
  });

  it("an unchecked toggle means hide the owner's name", () => {
    expect(parseBasics({ ...valid, showOwnerName: undefined, ownerName: "Ramesh" })).toMatchObject({ ok: true, patch: { ownerName: "Ramesh", showOwnerName: false } });
  });

  it("blank optional fields are left out, not saved as empty strings", () => {
    const r = parseBasics({ ...valid, ownerName: "   ", landmark: "" });
    expect(r.ok && r.patch.ownerName).toBeUndefined();
    expect(r.ok && r.patch.landmark).toBeUndefined();
  });
});

describe("onboarding steps", () => {
  it("shows six steps, without 'published'", () => {
    expect(VISIBLE_STEPS).toEqual(["basics", "talk", "menu", "look", "choose", "review"]);
  });

  it("advance moves forward, never backwards", () => {
    expect(advance("basics", "basics")).toBe("talk");
    expect(advance("look", "basics")).toBe("look"); // re-saving Basics later doesn't lose progress
    expect(advance("review", "review")).toBe("published");
    expect(advance("published", "review")).toBe("published");
  });

  it("owners can go back but not skip ahead", () => {
    expect(canOpen("menu", "basics")).toBe(true);
    expect(canOpen("menu", "menu")).toBe(true);
    expect(canOpen("menu", "look")).toBe(false);
  });

  it("builds step URLs", () => {
    expect(stepPath("abc", "talk")).toBe("/start/abc/talk");
    expect(stepPath("abc", "published")).toBe("/start/abc/done");
  });
});

describe("i18n", () => {
  const keys = (o: object, prefix = ""): string[] =>
    Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));

  it("Hindi has exactly the same keys as English", () => {
    expect(keys(hi).sort()).toEqual(keys(en).sort());
  });

  it("Hindi strings are actually translated (contain Devanagari)", () => {
    const flat = (o: object): unknown[] => Object.values(o).flatMap((v) => (v && typeof v === "object" ? flat(v) : [v]));
    const texts = flat(hi).filter((v): v is string => typeof v === "string" && !/^\d|^[\d\s]+$/.test(v));
    const untranslated = texts.filter((s) => !/[ऀ-ॿ]/.test(s) && !/^[\d\s\p{S}\p{P}]+$/u.test(s));
    expect(untranslated).toEqual([]);
  });
});
