import { describe, expect, it } from "vitest";
import { defaultHours, emptyProfile, type BusinessProfile } from "@/lib/profile/schema";
import { ctaHref, digits, fmtDay, fmtTime, groupedHours, initials, mapsUrl, orderedOfferings, spotlight } from "@/lib/site/helpers";
import { buttonClass, themeStyle } from "@/lib/site/theme";
import { seedProfile } from "@/seed/profile";
import { seedFestive, seedTraditional } from "@/seed/sitedocs";

describe("time formatting", () => {
  it.each([
    ["08:00", "8 am"],
    ["22:30", "10:30 pm"],
    ["12:00", "12 pm"],
    ["00:00", "12 am"],
    ["09:05", "9:05 am"],
  ])("fmtTime(%s) = %s", (input, out) => expect(fmtTime(input)).toBe(out));

  it("fmtTime of nothing is empty", () => expect(fmtTime(undefined)).toBe(""));

  it("fmtDay shows Closed for closed or missing days", () => {
    expect(fmtDay({ closed: true })).toBe("Closed");
    expect(fmtDay(undefined)).toBe("Closed");
    expect(fmtDay({ open: "08:00", close: "22:00", closed: false })).toBe("8 am – 10 pm");
  });
});

describe("groupedHours", () => {
  it("groups the seed week into weekdays, Saturday and Sunday", () => {
    expect(groupedHours(seedProfile)).toEqual([
      { label: "Mon – Fri", value: "8 am – 10 pm", closed: false },
      { label: "Saturday", value: "8 am – 10:30 pm", closed: false },
      { label: "Sunday", value: "9 am – 2 pm", closed: false },
    ]);
  });

  it("shows a closed day on its own row", () => {
    const p: BusinessProfile = { ...emptyProfile(), hours: defaultHours() };
    expect(groupedHours(p)).toEqual([
      { label: "Mon – Sat", value: "10 am – 8 pm", closed: false },
      { label: "Sunday", value: "Closed", closed: true },
    ]);
  });

  it("does not merge equal days that aren't next to each other", () => {
    const h = defaultHours();
    h.wed = { closed: true };
    const rows = groupedHours({ ...emptyProfile(), hours: h });
    expect(rows.map((r) => r.label)).toEqual(["Mon – Tue", "Wednesday", "Thu – Sat", "Sunday"]);
  });

  it("speaks Hindi when asked", () => {
    const p: BusinessProfile = { ...emptyProfile(), hours: defaultHours() };
    expect(groupedHours(p, "hi")).toEqual([
      { label: "सोम – शनि", value: "10 am – 8 pm", closed: false },
      { label: "रविवार", value: "बंद", closed: true },
    ]);
  });

  it("is empty when hours are unknown", () => {
    expect(groupedHours(emptyProfile())).toEqual([]);
  });
});

describe("CTA links", () => {
  it("WhatsApp link uses only digits and a URL-encoded greeting", () => {
    const href = ctaHref({ label: "x", action: "whatsapp" }, seedProfile);
    expect(href.startsWith("https://wa.me/919829000000?text=")).toBe(true);
    expect(href).toContain(encodeURIComponent("Hi Meera Sweets"));
  });

  it("WhatsApp falls back to the phone number", () => {
    const href = ctaHref({ label: "x", action: "whatsapp" }, { ...seedProfile, whatsapp: undefined, phone: "+91 11111 22222" });
    expect(href).toMatch(/^https:\/\/wa\.me\/911111122222\?/);
  });

  it("call link strips spaces", () => {
    expect(ctaHref({ label: "x", action: "call" }, seedProfile)).toBe("tel:+919829000000");
  });

  it("directions opens Google Maps with name and address", () => {
    expect(ctaHref({ label: "x", action: "directions" }, seedProfile)).toBe(mapsUrl(seedProfile));
    expect(mapsUrl(seedProfile)).toContain(encodeURIComponent("Meera Sweets, Shop 14"));
  });

  it("offerings scrolls to the menu section", () => {
    expect(ctaHref({ label: "x", action: "offerings" }, seedProfile)).toBe("#offerings");
  });
});

describe("small helpers", () => {
  it("digits keeps only numbers", () => {
    expect(digits("+91 98290-00000")).toBe("919829000000");
    expect(digits(undefined)).toBe("");
  });

  it("initials takes up to two words", () => {
    expect(initials("Aditya, Malviya Nagar")).toBe("AM");
    expect(initials("Sunita")).toBe("S");
    expect(initials(undefined)).toBe("?");
  });

  it("orderedOfferings keeps the owner's own order; spotlight picks the first bestseller", () => {
    const p = { ...emptyProfile(), offerings: [{ id: "a", name: "A" }, { id: "b", name: "B", featured: true }, { id: "c", name: "C" }] };
    expect(orderedOfferings(p).map((o) => o.id)).toEqual(["a", "b", "c"]);
    const s = spotlight(p);
    expect(s.first.id).toBe("b");
    expect(s.rest.map((o) => o.id)).toEqual(["a", "c"]);
    expect(spotlight({ ...p, offerings: p.offerings.map((o) => ({ ...o, featured: false })) }).first.id).toBe("a");
  });
});

describe("theme", () => {
  it("maps tokens to CSS variables", () => {
    const s = themeStyle(seedTraditional.theme) as Record<string, string>;
    expect(s["--primary"]).toBe("#8C1C13");
    expect(s["--font-heading"]).toBe("var(--f-rozha)");
    expect(s["--font-body"]).toBe("var(--f-lora)");
    expect(s["--radius"]).toBe("10px");
    expect(s["--section-y"]).toBe("5rem");
  });

  it("accent font falls back to the heading font", () => {
    const s = themeStyle(seedFestive.theme) as Record<string, string>;
    expect(s["--font-accent"]).toBe(s["--font-heading"]);
  });

  it("pill buttons are fully rounded", () => {
    expect((themeStyle(seedFestive.theme) as Record<string, string>)["--btn-radius"]).toBe("999px");
  });

  it("buttonClass follows the button style", () => {
    expect(buttonClass({ ...seedTraditional.theme, buttonStyle: "outline" })).toContain("site-btn-outline");
    expect(buttonClass(seedTraditional.theme)).toContain("site-btn-primary");
    expect(buttonClass(seedTraditional.theme, "secondary")).toContain("site-btn-secondary");
  });
});
