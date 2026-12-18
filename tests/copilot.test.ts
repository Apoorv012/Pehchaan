import { describe, expect, it, vi } from "vitest";
import { apply, describe as describeAction, describeAll, priceLike, script, timeWords, daysText, type Action } from "@/lib/copilot/actions";
import { seedProfile } from "@/seed/profile";
import { seedFestive, seedModern, seedTraditional } from "@/seed/sitedocs";

vi.mock("server-only", () => ({}));
const { feasible, ruleParse, toAction } = await import("@/lib/copilot/interpret");

const p = seedProfile;

describe("prices the way owners say them", () => {
  it("keeps the unit of the old price", () => {
    expect(priceLike("1200", "₹1,100/kg")).toBe("₹1,200/kg");
    expect(priceLike("45", "₹40/piece")).toBe("₹45/piece");
    expect(priceLike("500", "from ₹450")).toBe("from ₹500");
  });
  it("leaves a full price alone and adds ₹ to a bare one", () => {
    expect(priceLike("₹700/kg", "₹650/kg")).toBe("₹700/kg");
    expect(priceLike("15")).toBe("₹15");
    expect(priceLike("on request")).toBe("on request");
  });
});

describe("apply (the change without the UI)", () => {
  it("changes one price and nothing else", () => {
    const out = apply({ type: "set_price", item: "o1", price: "₹1,200/kg" }, p).profile;
    expect(out.offerings[0].price).toBe("₹1,200/kg");
    expect(out.offerings.slice(1)).toEqual(p.offerings.slice(1));
    expect(p.offerings[0].price).toBe("₹1,100/kg"); // input untouched
  });
  it("adds an item with a fresh id and removes one by id", () => {
    const added = apply({ type: "add_item", name: "Samosa", price: "₹15" }, p).profile;
    expect(added.offerings.at(-1)).toEqual({ id: "o7", name: "Samosa", price: "₹15" });
    expect(apply({ type: "remove_item", item: "o2" }, p).profile.offerings.some((o) => o.id === "o2")).toBe(false);
  });
  it("sets and closes days", () => {
    const h = apply({ type: "set_hours", days: ["mon", "tue"], open: "09:00", close: "21:00" }, p).profile.hours!;
    expect(h.mon).toEqual({ open: "09:00", close: "21:00", closed: false });
    expect(h.wed).toEqual(p.hours!.wed);
    expect(apply({ type: "close_days", days: ["sun"] }, p).profile.hours!.sun.closed).toBe(true);
  });
  it("hides a section without deleting it", () => {
    const site = apply({ type: "toggle_section", section: "gallery", show: false }, p, seedFestive).site!;
    const g = site.sections.find((s) => s.type === "gallery");
    expect(g?.hidden).toBe(true);
    expect(site.sections).toHaveLength(seedFestive.sections.length);
  });
});

describe("scripts (what the player does in the page)", () => {
  it("opens the right tab, types, then presses Save", () => {
    expect(script({ type: "set_price", item: "o1", price: "₹1,200/kg" })).toEqual([
      { kind: "go", tab: "menu" },
      { kind: "fill", target: "dash.menu.price.o1", value: "₹1,200/kg" },
      { kind: "click", target: "dash.menu.save" },
    ]);
  });
  it("new items fill the last row", () => {
    const s = script({ type: "add_item", name: "Samosa", price: "₹15" });
    expect(s.map((x) => x.kind)).toEqual(["go", "click", "fill", "fill", "click"]);
    expect(s[2]).toMatchObject({ target: "last:dash.menu.name." });
  });
  it("hours switch each day on, then pick both times", () => {
    const s = script({ type: "set_hours", days: ["sat"], open: "10:00", close: "22:00" });
    expect(s).toContainEqual({ kind: "ensure", target: "dash.hours.sat.toggle", on: true });
    expect(s).toContainEqual({ kind: "select", target: "dash.hours.sat.close", value: "22:00" });
    expect(s.at(-1)).toEqual({ kind: "click", target: "dash.hours.save" });
  });
});

describe("what the owner confirms", () => {
  it("shows before and after", () => {
    expect(describeAction({ type: "set_price", item: "o1", price: "₹1,200/kg" }, p, "en")).toBe("Change Kaju Katli's price from ₹1,100/kg to ₹1,200/kg?");
    expect(describeAction({ type: "set_price", item: "o1", price: "₹1,200/kg" }, p, "hi")).toContain("₹1,100/kg से ₹1,200/kg");
  });
  it("speaks times and days plainly", () => {
    expect(timeWords("12:00", "en")).toBe("12 noon");
    expect(timeWords("21:30", "en")).toBe("9:30 pm");
    expect(timeWords("09:00", "hi")).toBe("सुबह 9 बजे");
    expect(daysText(["mon", "tue", "wed", "thu", "fri", "sat"], "en")).toBe("Monday to Saturday");
    expect(daysText(["sat", "sun"], "en")).toBe("Saturday and Sunday");
  });
  it("lists several changes in one question", () => {
    const all: Action[] = [{ type: "close_days", days: ["sun"] }, { type: "set_price", item: "o2", price: "₹700/kg" }];
    expect(describeAll(all, p, "en")).toBe("Make these 2 changes?\n1. Show your shop as closed on Sunday\n2. Change Ghevar's price from ₹650/kg to ₹700/kg");
  });
});

describe("turning model output into a checked action", () => {
  it("accepts an item name instead of an id, and keeps the unit", () => {
    expect(toAction({ type: "set_price", item: "kaju katli", price: "1250" }, p)).toEqual({ type: "set_price", item: "o1", price: "₹1,250/kg" });
  });
  it("refuses what doesn't hold together", () => {
    expect(toAction({ type: "set_price", item: "pizza", price: "100" }, p)).toBeNull(); // no such item
    expect(toAction({ type: "set_hours", days: ["mon"], open: "9am", close: "21:00" }, p)).toBeNull(); // bad time
    expect(toAction({ type: "toggle_section", section: "gallery" }, p)).toBeNull(); // show missing
  });
  it("pads 9:00 to 09:00", () => {
    expect(toAction({ type: "set_hours", days: ["mon"], open: "9:00", close: "21:00" }, p)).toMatchObject({ open: "09:00" });
  });
});

describe("rules when there is no AI", () => {
  it("understands price changes in English and Hinglish", () => {
    expect(ruleParse("change kaju katli price to 1200", p)).toEqual({ type: "set_price", item: "o1", price: "₹1,200/kg" });
    expect(ruleParse("ghevar ka daam 700 kar do", p)).toEqual({ type: "set_price", item: "o2", price: "₹700/kg" });
  });
  it("understands a rename", () => {
    expect(ruleParse("Rename my shop to Meera Sweets & Namkeen", p)).toEqual({ type: "rename_shop", name: "Meera Sweets & Namkeen" });
  });
  it("gives up rather than guessing", () => {
    expect(ruleParse("make it look nicer", p)).toBeNull();
  });
});

describe("only changes the site can take", () => {

  it("drops switches for missing sections or ones already that way", () => {
    const hideGallery: Action = { type: "toggle_section", section: "gallery", show: false };
    const showReviews: Action = { type: "toggle_section", section: "testimonials", show: true };
    const price: Action = { type: "set_price", item: "o1", price: "₹1,200/kg" };
    expect(feasible([hideGallery, price], seedModern)).toEqual([price]); // no gallery there
    expect(feasible([showReviews], seedTraditional)).toEqual([]); // already shown
    expect(feasible([hideGallery], seedFestive)).toEqual([hideGallery]);
  });
});
