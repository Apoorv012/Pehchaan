import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The interview's backend services against an in-memory MongoDB, with Gemini mocked.
 * Proves the guardrails: the model proposes, code decides.
 */
delete process.env.MONGODB_URI;
process.env.MONGODB_DB = "pehchaan-test-talk";
process.env.GEMINI_API_KEY = "test-key"; // turns the AI path on; the model module itself is mocked below

vi.mock("server-only", () => ({}));
// The logged-in account: owns every business these tests make, unless a test says otherwise.
const OWNER = "6b0000000000000000000001";
let me: string | null = OWNER;
const aiTurn = vi.fn();
vi.mock("@/lib/interview/ai", () => ({ aiInterviewTurn: (...args: unknown[]) => aiTurn(...args) }));

const { db, disconnectDb } = await import("@/lib/db/mongo");
const { Business, Interview } = await import("@/lib/db/models");
const talk = await import("@/server/services/talk");
const ctx = () => ({ accountId: me });
const getTalk = (id: string) => talk.getTalk(ctx(), id);
const answerTalk = (id: string, a: Parameters<typeof talk.answerTalk>[2]) => talk.answerTalk(ctx(), id, a);
const redoTalkSlot = (id: string, slot: Parameters<typeof talk.redoTalkSlot>[2]) => talk.redoTalkSlot(ctx(), id, slot);
const finishTalk = (id: string) => talk.finishTalk(ctx(), id);
const { emptyProfile, defaultHours } = await import("@/lib/profile/schema");
const { AiUnavailable } = await import("@/lib/ai/gemini");

let id: string;

beforeAll(async () => {
  const conn = await db();
  expect(conn.connection.host).toMatch(/127\.0\.0\.1|localhost/);
});
afterAll(() => disconnectDb());

beforeEach(async () => {
  aiTurn.mockReset();
  me = OWNER;
  const profile = { ...emptyProfile("en"), name: "Gupta Tailors", city: "Jaipur", phone: "+91 98290 12345", address: "MI Road" };
  const biz = await Business.create({ slug: `draft-${Date.now()}`, status: "talk", profile, owner: OWNER });
  id = String(biz._id);
});

const lastAgent = (turns: { role: string; slot: string; text: string }[]) => [...turns].reverse().find((t) => t.role === "agent")!;

describe("talk actions", () => {
  it("starts with the scripted first question, once", async () => {
    const a = await getTalk(id);
    const b = await getTalk(id);
    expect(a!.turns).toHaveLength(1);
    expect(a!.turns[0]).toMatchObject({ role: "agent", slot: "since" });
    expect(b!.turns).toHaveLength(1);
    expect(await Interview.countDocuments({ businessId: id })).toBe(1);
  });

  it("uses the model's extraction and question when it picks an open topic", async () => {
    await getTalk(id);
    aiTurn.mockResolvedValue({
      extracted: { since: 1998, services: ["Alterations"] },
      nextSlot: "differentiator",
      question: "Since 1998! What makes people come back to you?",
      options: ["Perfect fitting", "Fair prices"],
    });
    const s = await answerTalk(id, { slot: "since", mode: "chat", text: "papa started it in 1998, we also do alterations" });
    expect(s.profile.since).toBe(1998);
    expect(s.profile.services).toEqual(["Alterations"]); // bonus fact from the same answer
    expect(lastAgent(s.turns)).toMatchObject({ slot: "differentiator", text: "Since 1998! What makes people come back to you?" });
    expect(s.usedAi).toBe(true);
    const saved = await Business.findById(id).lean();
    expect(saved!.profile.since).toBe(1998);
  });

  it("never lets the model pick hours or a closed topic", async () => {
    await getTalk(id);
    aiTurn.mockResolvedValue({ extracted: { since: 2001 }, nextSlot: "hours", question: "When are you open?" });
    const s = await answerTalk(id, { slot: "since", mode: "chat", text: "2001" });
    expect(lastAgent(s.turns)).toMatchObject({ slot: "customers" }); // scripted fallback
    expect(lastAgent(s.turns).text).not.toBe("When are you open?");

    aiTurn.mockResolvedValue({ extracted: {}, nextSlot: "since", question: "And which year again?" }); // already filled
    const s2 = await answerTalk(id, { slot: "customers", mode: "chat", text: "mostly wedding families" });
    expect(lastAgent(s2.turns).slot).not.toBe("since");
  });

  it("falls back to the owner's own words and a scripted question when Gemini fails", async () => {
    await getTalk(id);
    aiTurn.mockRejectedValue(new AiUnavailable("slow", "timeout"));
    const s = await answerTalk(id, { slot: "since", mode: "chat", text: "20 saal ho gaye" });
    expect(s.profile.since).toBe(new Date().getFullYear() - 20);
    expect(lastAgent(s.turns)).toMatchObject({ slot: "customers" });
    expect(s.usedAi).toBe(false);
  });

  it("taps, skips and the hours picker never call the model", async () => {
    await getTalk(id);
    await answerTalk(id, { slot: "since", mode: "tap", skip: true });
    const s = await answerTalk(id, { slot: "customers", mode: "tap", values: ["Families", "Tourists"] });
    expect(s.profile.customers).toBe("Families, Tourists");
    expect(aiTurn).not.toHaveBeenCalled();
  });

  it("rejects an answer to a question that wasn't asked", async () => {
    await getTalk(id);
    await expect(answerTalk(id, { slot: "hours", mode: "tap", hours: defaultHours() })).rejects.toThrow(/already answered/);
  });

  it("finishes when required topics are answered and the rest skipped", async () => {
    let s = (await getTalk(id))!;
    while (!s.done) {
      const q = lastAgent(s.turns).slot as import("@/lib/interview/slots").TalkSlot;
      s =
        q === "hours"
          ? await answerTalk(id, { slot: "hours", mode: "tap", hours: defaultHours() })
          : q === "customers" || q === "differentiator"
            ? await answerTalk(id, { slot: q, mode: "tap", values: ["Families"] })
            : await answerTalk(id, { slot: q, mode: "tap", skip: true });
    }
    expect(s.profile.hours).toEqual(defaultHours());
    expect(s.turns.filter((t) => t.role === "owner").length).toBeLessThanOrEqual(10);
    expect((await Interview.findOne({ businessId: id }).lean())!.done).toBe(true);
  });

  it("'Change' re-asks a topic and a new list replaces the old one", async () => {
    await getTalk(id);
    await answerTalk(id, { slot: "since", mode: "tap", skip: true });
    await answerTalk(id, { slot: "customers", mode: "tap", skip: true });
    await answerTalk(id, { slot: "differentiator", mode: "tap", skip: true });
    await answerTalk(id, { slot: "services", mode: "tap", values: ["Home delivery"] });
    const r = await redoTalkSlot(id, "services");
    expect(lastAgent(r.turns).slot).toBe("services");
    const s = await answerTalk(id, { slot: "services", mode: "tap", values: ["Bulk orders"] });
    expect(s.profile.services).toEqual(["Bulk orders"]);
  });

  it("Continue moves the business to the menu step", async () => {
    expect(await finishTalk(id)).toEqual({ redirect: `/start/${id}/menu` });
    expect((await Business.findById(id).lean())!.status).toBe("menu");
  });

  it("refuses someone who doesn't own the business, and anyone logged out", async () => {
    me = "6b0000000000000000000002";
    await expect(getTalk(id)).rejects.toThrow("Not allowed");
    me = null;
    await expect(finishTalk(id)).rejects.toThrow("Not allowed");
    expect((await Business.findById(id).lean())!.status).toBe("talk");
  });
});
