import { describe, expect, it } from "vitest";
import { shopPhoto } from "@/components/sections/shared";
import { moved } from "@/lib/list";
import { itemsToOfferings, offeringsToItems } from "@/lib/menu/items";
import { PHOTO_URL } from "@/lib/photos";
import { emptyProfile, type BusinessProfile } from "@/lib/profile/schema";
import { moveDescriptionsToNotes } from "@/lib/site/notes";
import { tokeniseText } from "@/lib/site/tokens";
import type { SiteDoc } from "@/lib/site/schema";
import { seedFestive } from "@/seed/sitedocs";

const P1 = "/api/photo/0123456789abcdef01234567";
const P2 = "/api/photo/89abcdef0123456789abcdef";

const profile = (over: Partial<BusinessProfile> = {}): BusinessProfile => ({
  ...emptyProfile(),
  name: "Massage your Way",
  offerings: [
    { id: "o1", name: "Oil", price: "₹1,200", note: "Come in comfy clothes" },
    { id: "o2", name: "Head massage", price: "₹800" },
  ],
  ...over,
});

const withDescriptions = (d: Record<string, string>): SiteDoc => ({
  ...seedFestive,
  sections: seedFestive.sections.map((s) => (s.type === "offerings" ? { ...s, content: { ...s.content, descriptions: d } } : s)),
}) as SiteDoc;

describe("item descriptions live in the item's note", () => {
  it("fills only empty notes, marks them as AI-written, and clears the site's copies", () => {
    const { doc, offerings, moved: n } = moveDescriptionsToNotes(withDescriptions({ o1: "Smooth and nourishing.", o2: "Eases daily stress for {{name}} regulars." }), profile());
    expect(n).toBe(1);
    expect(offerings[0]).toMatchObject({ note: "Come in comfy clothes" });
    expect(offerings[0].aiNote).toBeUndefined(); // the owner's own words are never replaced
    expect(offerings[1]).toMatchObject({ note: "Eases daily stress for Massage your Way regulars.", aiNote: true }); // placeholders resolved
    const off = doc.sections.find((s) => s.type === "offerings");
    expect(off?.type === "offerings" && off.content.descriptions).toEqual({});
  });

  it("keeps the AI flag and photo through the onboarding menu save", () => {
    const items = offeringsToItems([{ id: "o2", name: "Head massage", note: "Eases stress", aiNote: true, photo: P1 }]);
    expect(itemsToOfferings(items, [])[0]).toEqual({ id: "o1", name: "Head massage", note: "Eases stress", aiNote: true, photo: P1 });
    // An AI flag without a note means nothing.
    expect(itemsToOfferings([{ name: "X", aiNote: true }], [])[0].aiNote).toBeUndefined();
  });
});

describe("one-word item names", () => {
  it("are not swapped for a placeholder when used as an everyday word", () => {
    const p = profile();
    expect(tokeniseText("Thai massage without any oil.", p).text).toBe("Thai massage without any oil.");
    expect(tokeniseText("Try our Oil massage.", p).text).toBe("Try our {{offering:o1}} massage.");
    expect(tokeniseText("A relaxing head massage.", p).text).toBe("A relaxing {{offering:o2}}."); // longer names still match any case
  });
});

describe("photos", () => {
  it("only accepts our own photo URLs", () => {
    expect(PHOTO_URL.test(P1)).toBe(true);
    expect(PHOTO_URL.test("https://evil.example/x.jpg")).toBe(false);
    expect(PHOTO_URL.test("/api/photo/../../etc")).toBe(false);
  });

  it("empty shop slots borrow item photos, so the site shows something real", () => {
    expect(shopPhoto(profile({ photos: [P2] }), 0)).toBe(P2);
    expect(shopPhoto(profile(), 1)).toBeUndefined();
    const withItem = profile({ offerings: [{ id: "o1", name: "Oil", photo: P1 }] });
    expect(shopPhoto(withItem, 0)).toBe(P1);
    expect(shopPhoto({ ...withItem, photos: ["", P2] }, 1)).toBe(P2);
  });
});

describe("moving items", () => {
  it("swaps with the neighbour and does nothing at the ends", () => {
    expect(moved(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(moved(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
    const list = ["a", "b"];
    expect(moved(list, 0, -1)).toBe(list);
    expect(moved(list, 1, 1)).toBe(list);
  });
});
