import { describe, expect, it } from "vitest";
import { applyAnswer, isDone, MAX_OWNER_TURNS, nextSlot, parseSince, remainingSlots, scriptedQuestion, timesAsked, understoodFacts, type Turn } from "@/lib/interview/machine";
import { REQUIRED_TALK, SLOTS, slotFilled, TALK_SLOTS } from "@/lib/interview/slots";
import { defaultHours, emptyProfile, mergeProfile, type BusinessProfile } from "@/lib/profile/schema";
import { seedProfile } from "@/seed/profile";

const NOW = new Date("2026-12-16");
const q = (slot: Turn["slot"]): Turn => ({ role: "agent", slot, kind: SLOTS[slot].kind, text: "?" });
const a = (slot: Turn["slot"], extra: Partial<Extract<Turn, { role: "owner" }>> = {}): Turn => ({ role: "owner", slot, mode: "chat", text: "x", ...extra });

describe("slot specs", () => {
  it("every slot has an English and a Hindi question", () => {
    for (const s of TALK_SLOTS) {
      expect(SLOTS[s].question.en.length).toBeGreaterThan(5);
      expect(SLOTS[s].question.hi).toMatch(/[ऀ-ॿ]/);
    }
  });

  it("chip options have the same count in both languages", () => {
    for (const s of TALK_SLOTS) if (SLOTS[s].options) expect(SLOTS[s].options!.hi).toHaveLength(SLOTS[s].options!.en.length);
  });

  it("hours, customers and differentiator are required", () => {
    expect(REQUIRED_TALK).toEqual(["customers", "differentiator", "hours"]);
  });
});

describe("state machine", () => {
  const empty = emptyProfile();

  it("starts with the first unfilled topic", () => {
    expect(nextSlot(empty, [])).toBe("since");
    expect(nextSlot({ ...empty, since: 1990 }, [])).toBe("customers");
  });

  it("a fully known business needs no interview", () => {
    expect(isDone(seedProfile, [])).toBe(true);
    expect(nextSlot(seedProfile, [])).toBeNull();
  });

  it("asks a required topic twice, an optional one once", () => {
    const turns = [q("customers"), a("customers"), q("story"), a("story")];
    const left = remainingSlots(empty, turns);
    expect(left).toContain("customers"); // required, asked once: one more try
    expect(left).not.toContain("story"); // optional, asked once: done
    expect(remainingSlots(empty, [...turns, q("customers"), a("customers")])).not.toContain("customers");
  });

  it("a skip means don't ask again, even for required topics", () => {
    const turns = [q("hours"), a("hours", { skipped: true })];
    expect(timesAsked(turns, "hours")).toBe(Infinity);
    expect(remainingSlots(empty, turns)).not.toContain("hours");
  });

  it("stops after the turn cap even if topics remain", () => {
    const turns: Turn[] = [];
    for (let i = 0; i < MAX_OWNER_TURNS; i++) turns.push(q("story"), a("story"));
    expect(isDone(empty, turns)).toBe(true);
  });

  it("code, not the model, decides the interview is over", () => {
    const filled: BusinessProfile = mergeProfile(empty, { customers: "families", differentiator: "quality", hours: defaultHours() });
    const turns = TALK_SLOTS.filter((s) => !REQUIRED_TALK.includes(s)).flatMap((s) => [q(s), a(s, { skipped: true })]);
    expect(isDone(filled, turns)).toBe(true);
    expect(isDone(empty, turns)).toBe(false); // required topics still open
  });

  it("scripted questions come in the owner's language with chips", () => {
    const hi = scriptedQuestion("services", "hi");
    expect(hi).toMatchObject({ role: "agent", slot: "services", kind: "multi" });
    expect(hi.text).toMatch(/[ऀ-ॿ]/);
    expect(hi.options).toContain("होम डिलीवरी");
  });
});

describe("parseSince", () => {
  it.each([
    ["1998 mein shuru kiya", { since: 1998 }],
    ["since 2004", { since: 2004 }],
    ["१९८७ से", { since: 1987 }],
    ["20 saal ho gaye", { since: 2006 }],
    ["15 years", { since: 2011 }],
    ["करीब 30 साल से", { since: 1996 }],
  ])("%s", (text, out) => expect(parseSince(text, NOW)).toEqual(out));

  it("ignores years in the future and text with no year", () => {
    expect(parseSince("2031 mein", NOW)).toEqual({});
    expect(parseSince("bahut pehle", NOW)).toEqual({});
  });
});

describe("applyAnswer", () => {
  it("maps tapped chips exactly", () => {
    expect(applyAnswer({ slot: "services", mode: "tap", values: ["Home delivery", "Bulk orders"] })).toEqual({ services: ["Home delivery", "Bulk orders"] });
    expect(applyAnswer({ slot: "customers", mode: "tap", values: ["Students", "Tourists"] })).toEqual({ customers: "Students, Tourists" });
  });

  it("'None of these' means an empty list, not a service", () => {
    expect(applyAnswer({ slot: "services", mode: "tap", values: ["None of these"] })).toEqual({ services: [] });
  });

  it("keeps chips and extra typed words together", () => {
    expect(applyAnswer({ slot: "differentiator", mode: "chat", values: ["Fair prices"], text: "and 20 years of trust" })).toEqual({ differentiator: "Fair prices, and 20 years of trust" });
  });

  it("splits typed lists", () => {
    expect(applyAnswer({ slot: "services", mode: "chat", text: "delivery, bulk orders aur alteration" })).toEqual({ services: ["delivery", "bulk orders", "alteration"] });
  });

  it("validates hours from the picker", () => {
    expect(applyAnswer({ slot: "hours", mode: "tap", hours: defaultHours() })).toEqual({ hours: defaultHours() });
    expect(applyAnswer({ slot: "hours", mode: "tap", hours: { mon: "nonsense" } as never })).toEqual({});
  });

  it("a quote becomes a testimonial, a skip changes nothing", () => {
    expect(applyAnswer({ slot: "testimonials", mode: "voice", text: "Best fitting in town" })).toEqual({ testimonials: [{ quote: "Best fitting in town" }] });
    expect(applyAnswer({ slot: "customers", mode: "chat", text: "anyone", skip: true })).toEqual({});
  });

  it("start year from free text", () => {
    expect(applyAnswer({ slot: "since", mode: "chat", text: "1998" }, NOW)).toEqual({ since: 1998 });
  });
});

describe("understoodFacts", () => {
  it("lists what we know in plain words", () => {
    const facts = understoodFacts(seedProfile);
    expect(facts.map((f) => f.slot)).toEqual(TALK_SLOTS.filter((s) => slotFilled(seedProfile, s)));
    expect(facts.find((f) => f.slot === "since")?.value).toBe("1987");
    expect(facts.find((f) => f.slot === "services")?.value).toContain("Home delivery");
  });
});
