import { describe, expect, it } from "vitest";
import {
  BusinessProfileSchema,
  defaultHours,
  emptyProfile,
  isSlotFilled,
  mergeProfile,
  missingRequired,
  REQUIRED_SLOTS,
  type Offering,
} from "@/lib/profile/schema";
import { seedProfile } from "@/seed/profile";

describe("BusinessProfileSchema", () => {
  it("accepts the seed profile", () => {
    expect(BusinessProfileSchema.safeParse(seedProfile).success).toBe(true);
  });

  it("fills array defaults on an empty object", () => {
    const p = BusinessProfileSchema.parse({});
    expect(p.offerings).toEqual([]);
    expect(p.services).toEqual([]);
    expect(p.testimonials).toEqual([]);
    expect(p.language).toBe("en");
  });

  it("rejects an unknown language", () => {
    expect(BusinessProfileSchema.safeParse({ language: "fr" }).success).toBe(false);
  });

  it("defaults a day's closed flag to false", () => {
    const p = BusinessProfileSchema.parse({ hours: { ...defaultHours(), mon: { open: "09:00", close: "18:00" } } });
    expect(p.hours?.mon.closed).toBe(false);
  });
});

describe("slots", () => {
  it("treats empty strings and empty arrays as missing", () => {
    const p = { ...emptyProfile(), name: "   ", offerings: [] };
    expect(isSlotFilled(p, "name")).toBe(false);
    expect(isSlotFilled(p, "offerings")).toBe(false);
  });

  it("reports every required slot missing on an empty profile", () => {
    expect(missingRequired(emptyProfile())).toEqual([...REQUIRED_SLOTS]);
  });

  it("reports nothing missing for the seed profile", () => {
    expect(missingRequired(seedProfile)).toEqual([]);
  });

  it("emptyProfile keeps the chosen language", () => {
    expect(emptyProfile("hi").language).toBe("hi");
  });
});

describe("defaultHours", () => {
  it("opens Monday to Saturday and closes Sunday", () => {
    const h = defaultHours();
    expect(h.mon.closed).toBe(false);
    expect(h.sat.open).toBe("10:00");
    expect(h.sun.closed).toBe(true);
  });
});

describe("mergeProfile", () => {
  const base = { ...emptyProfile(), name: "Meera Sweets", offerings: [{ id: "o1", name: "Kaju Katli", price: "₹1,100/kg" }] };

  it("overwrites scalars", () => {
    expect(mergeProfile(base, { name: "Meera Sweets & Namkeen" }).name).toBe("Meera Sweets & Namkeen");
  });

  it("does not mutate the base profile", () => {
    mergeProfile(base, { name: "Other", offerings: [{ id: "x", name: "Ghevar" }] });
    expect(base.name).toBe("Meera Sweets");
    expect(base.offerings).toHaveLength(1);
  });

  it("ignores undefined, null and blank values instead of erasing facts", () => {
    const out = mergeProfile(base, { name: "", city: undefined, address: null as unknown as string });
    expect(out.name).toBe("Meera Sweets");
    expect(out.city).toBeUndefined();
  });

  it("updates an offering matched by name, case-insensitively, keeping its id", () => {
    const out = mergeProfile(base, { offerings: [{ id: "new", name: "kaju katli", price: "₹1,200/kg" }] });
    expect(out.offerings).toHaveLength(1);
    expect(out.offerings[0]).toMatchObject({ id: "o1", name: "Kaju Katli", price: "₹1,200/kg" });
  });

  it("keeps an offering's existing price when the patch leaves it out", () => {
    const out = mergeProfile(base, { offerings: [{ name: "Kaju Katli", note: "fresh daily", price: undefined } as Offering] });
    expect(out.offerings[0]).toMatchObject({ price: "₹1,100/kg", note: "fresh daily" });
  });

  it("gives new offerings an id when the extraction has none", () => {
    const out = mergeProfile(base, { offerings: [{ name: "Ghevar", price: "₹650/kg" } as Offering, { name: "Rasmalai" } as Offering] });
    const ids = out.offerings.map((o) => o.id);
    expect(ids.every((id) => typeof id === "string" && id.length > 0)).toBe(true);
    expect(new Set(ids).size).toBe(3);
  });

  it("appends to other arrays without duplicates", () => {
    const withTone = mergeProfile(base, { toneWords: ["warm", "traditional"] });
    const again = mergeProfile(withTone, { toneWords: ["warm", "trusted"] });
    expect(again.toneWords).toEqual(["warm", "traditional", "trusted"]);
  });

  it("merges hours per day on top of defaults", () => {
    const out = mergeProfile(base, { hours: { sun: { open: "09:00", close: "14:00", closed: false } } as never });
    expect(out.hours?.sun).toEqual({ open: "09:00", close: "14:00", closed: false });
    expect(out.hours?.mon).toEqual(defaultHours().mon);
  });

  it("produces a profile that still passes the schema", () => {
    const out = mergeProfile(base, { offerings: [{ name: "Ghevar" } as Offering], toneWords: ["warm"] });
    expect(BusinessProfileSchema.safeParse(out).success).toBe(true);
  });
});
