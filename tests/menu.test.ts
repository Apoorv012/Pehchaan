import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { dedupe, formatPrice, fromExtracted, itemsToOfferings, mergeItems, normaliseUnit, offeringsToItems, parseMenuText } from "@/lib/menu/items";
import { htmlToText, isPrivateIp } from "@/lib/net/fetchPage";

describe("prices", () => {
  it.each([
    [[1100, "kg"], "₹1,100/kg"],
    [[1100, "kilo"], "₹1,100/kg"],
    [[25, "1 pc"], "₹25/piece"],
    [[40, "piece"], "₹40/piece"],
    [[180, undefined], "₹180"],
    [[60, "250 g"], "₹60/250 g"],
  ] as const)("%j → %s", ([n, unit], out) => expect(formatPrice(n, unit)).toBe(out));

  it.each([
    ["₹3,500 se shuru", "from ₹3,500"],
    ["3500 onwards", "from ₹3,500"],
    ["₹100 se ₹200", "₹100–₹200"],
    ["200-300", "₹200–₹300"],
    ["Rs. 450", "₹450"],
    ["on request", "on request"],
  ])("text price %s → %s", (t, out) => expect(formatPrice(undefined, undefined, t)).toBe(out));

  it("ignores zero, negative and missing prices", () => {
    expect(formatPrice(0)).toBeUndefined();
    expect(formatPrice(-5)).toBeUndefined();
    expect(formatPrice()).toBeUndefined();
  });

  it("normalises Hindi and short units", () => {
    expect(normaliseUnit("किलो")).toBe("kg");
    expect(normaliseUnit("per plate")).toBe("plate");
    expect(normaliseUnit("pcs")).toBe("piece");
  });
});

describe("parseMenuText (no-AI fallback)", () => {
  it("reads a spoken Hinglish list", () => {
    expect(parseMenuText("gents shirt silai 450, pant 550 rupay, sherwani silai 3500 se shuru, blouse 400 aur alteration 100 se 200")).toEqual([
      { name: "Gents shirt silai", price: "₹450" },
      { name: "Pant", price: "₹550" },
      { name: "Sherwani silai", price: "from ₹3,500" },
      { name: "Blouse", price: "₹400" },
      { name: "Alteration", price: "₹100–₹200" },
    ]);
  });

  it("units, rupee words and Devanagari digits", () => {
    expect(parseMenuText("kaju katli 1100 rupees kilo, ladoo ५२० ka kilo, chai 20/cup")).toEqual([
      { name: "Kaju katli", price: "₹1,100/kg" },
      { name: "Ladoo", price: "₹520/kg" },
      { name: "Chai", price: "₹20/cup" },
    ]);
  });

  it("keeps items without prices, merges duplicates", () => {
    expect(parseMenuText("samosa, Samosa 20, kachori")).toEqual([{ name: "Samosa", price: "₹20" }, { name: "Kachori" }]);
  });
});

describe("item lists", () => {
  it("model output → clean items", () => {
    expect(fromExtracted({ items: [{ name: "  kaju   katli ", price: 1200, unit: "kg" }, { name: "Thali", priceText: "from 180" }, { name: "" }] })).toEqual([
      { name: "Kaju katli", price: "₹1,200/kg", note: undefined },
      { name: "Thali", price: "from ₹180", note: undefined },
    ]);
  });

  it("new results never overwrite what the owner already edited", () => {
    const mine = [{ name: "Ghevar", price: "₹700/kg" }];
    expect(mergeItems(mine, [{ name: "ghevar", price: "₹650/kg", note: "with rabdi" }, { name: "Feni" }])).toEqual([
      { name: "Ghevar", price: "₹700/kg", note: "with rabdi" },
      { name: "Feni" },
    ]);
  });

  it("dedupe ignores case and spacing", () => {
    expect(dedupe([{ name: "Kaju  Katli" }, { name: "kaju katli", price: "₹1" }])).toHaveLength(1);
  });

  it("confirmed list → offerings: kept names keep their ids, deleted ones go, new ones get fresh ids", () => {
    const existing = [
      { id: "o1", name: "Kaju Katli", price: "₹1,100/kg" },
      { id: "o2", name: "Ghevar" },
      { id: "o3", name: "Feni" },
    ];
    const out = itemsToOfferings([{ name: "Kaju katli", price: "₹1,200/kg", featured: true }, { name: "Feni" }, { name: "Rasmalai", price: "₹40/piece" }], existing);
    expect(out).toEqual([
      { id: "o1", name: "Kaju katli", price: "₹1,200/kg", featured: true },
      { id: "o3", name: "Feni" },
      { id: "o4", name: "Rasmalai", price: "₹40/piece" },
    ]);
    expect(offeringsToItems(out)[0]).toEqual({ name: "Kaju katli", price: "₹1,200/kg", note: undefined, featured: true });
  });
});

describe("link safety", () => {
  it.each(["127.0.0.1", "10.1.2.3", "192.168.0.5", "172.20.1.1", "169.254.169.254", "0.0.0.0", "::1", "fd00::1", "::ffff:127.0.0.1", "100.64.0.1"])("%s is private", (ip) => expect(isPrivateIp(ip)).toBe(true));
  it.each(["8.8.8.8", "142.250.183.14", "2606:4700::1111"])("%s is public", (ip) => expect(isPrivateIp(ip)).toBe(false));

  it("page text drops scripts and keeps lines", () => {
    expect(htmlToText("<html><script>var a=1</script><h1>Menu</h1><p>Kaju &amp; Katli</p><li>Ghevar ₹650</li></html>")).toBe("Menu\nKaju & Katli\nGhevar ₹650");
  });
});
