import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Runs against an in-memory MongoDB (mongodb-memory-server), never the real database:
 * MONGODB_URI is cleared before the db module loads.
 * The first run downloads a MongoDB binary, which can take a minute.
 */
delete process.env.MONGODB_URI;
process.env.MONGODB_DB = "pehchaan-test";

const { db, disconnectDb } = await import("@/lib/db/mongo");
const { DEMO_SLUG, ensureSeed, freshenDemo, resetDemo } = await import("@/lib/db/seed");
const { AgentCard, Business, Enquiry, Invoice, Photo, Sale } = await import("@/lib/db/models");
const { BusinessProfileSchema } = await import("@/lib/profile/schema");
const { SiteDocSchema } = await import("@/lib/site/schema");
const { seedEnquiries, seedInvoices, seedSales } = await import("@/seed/ops");

beforeAll(async () => {
  const conn = await db();
  expect(conn.connection.host).toMatch(/127\.0\.0\.1|localhost/); // guard: never Atlas
});

afterAll(async () => {
  await disconnectDb();
});

describe("seeding", () => {
  it("db() creates the demo business on first connect", async () => {
    const biz = await Business.findOne({ slug: DEMO_SLUG }).lean();
    expect(biz?.status).toBe("published");
    expect(biz?.isDemo).toBe(true);
  });

  it("seeds all the day-to-day data, linked to the business", async () => {
    const biz = await Business.findOne({ slug: DEMO_SLUG }).lean();
    const businessId = biz!._id;
    expect(await Enquiry.countDocuments({ businessId })).toBe(seedEnquiries.length);
    expect(await Invoice.countDocuments({ businessId })).toBe(seedInvoices.length);
    expect(await Sale.countDocuments({ businessId })).toBe(seedSales.length);
  });

  it("stored profile and site still pass their zod schemas after a round trip", async () => {
    const biz = await Business.findOne({ slug: DEMO_SLUG }).lean();
    expect(BusinessProfileSchema.safeParse(biz!.profile).success).toBe(true);
    expect(SiteDocSchema.safeParse(biz!.site).success).toBe(true);
    expect(biz!.versions).toHaveLength(3);
    for (const v of biz!.versions) expect(SiteDocSchema.safeParse(v).success).toBe(true);
  });

  it("ensureSeed is idempotent", async () => {
    await ensureSeed();
    await ensureSeed();
    expect(await Business.countDocuments({ slug: DEMO_SLUG })).toBe(1);
    expect(await Enquiry.countDocuments()).toBe(seedEnquiries.length);
  });

  it("resetDemo wipes edits and leftovers, then recreates everything once", async () => {
    const before = await Business.findOne({ slug: DEMO_SLUG }).lean();
    await Business.updateOne({ slug: DEMO_SLUG }, { $set: { "profile.name": "Edited Name" } });
    await AgentCard.create({ businessId: before!._id, title: "stale card" });

    await resetDemo();

    const after = await Business.findOne({ slug: DEMO_SLUG }).lean();
    expect(after!.profile.name).toBe("Meera Sweets");
    expect(String(after!._id)).not.toBe(String(before!._id));
    expect(await Business.countDocuments({ slug: DEMO_SLUG })).toBe(1);
    expect(await AgentCard.countDocuments()).toBe(0);
    expect(await Enquiry.countDocuments()).toBe(seedEnquiries.length);
    expect(await Sale.countDocuments({ businessId: before!._id })).toBe(0);
    expect(await Photo.countDocuments({ business: before!._id })).toBe(0);
  });

  it("the demo comes with its photos: 4 of the shop and one per item, all stored", async () => {
    const biz = await Business.findOne({ slug: DEMO_SLUG }).lean();
    const urls = [...biz!.profile.photos, ...biz!.profile.offerings.map((o) => o.photo)];
    expect(biz!.profile.photos).toHaveLength(4);
    expect(urls.every((u) => /^\/api\/photo\/[a-f0-9]{24}$/.test(u ?? ""))).toBe(true);
    expect(await Photo.countDocuments({ business: biz!._id })).toBe(urls.length);
  });

  it("freshenDemo keeps recent edits and an untouched demo, and resets edits left idle", async () => {
    await resetDemo();
    const fresh = await Business.findOne({ slug: DEMO_SLUG }).lean();
    await freshenDemo(); // never edited: left alone
    expect(String((await Business.findOne({ slug: DEMO_SLUG }).lean())!._id)).toBe(String(fresh!._id));

    // Edited just now: a walkthrough in progress keeps its changes.
    await Business.collection.updateOne({ _id: fresh!._id }, { $set: { "profile.name": "ABC Restaurant", updatedAt: new Date(Date.now() + 10_000) } });
    await freshenDemo();
    expect((await Business.findOne({ slug: DEMO_SLUG }).lean())!.profile.name).toBe("ABC Restaurant");

    // Edited, then left alone for an hour: the next visitor gets the seeded shop.
    const hourAgo = new Date(Date.now() - 60 * 60_000);
    await Business.collection.updateOne({ _id: fresh!._id }, { $set: { createdAt: new Date(+hourAgo - 60_000), updatedAt: hourAgo } });
    await freshenDemo();
    expect((await Business.findOne({ slug: DEMO_SLUG }).lean())!.profile.name).toBe("Meera Sweets");
  });
});

describe("seed data supports the agent inbox scenarios", () => {
  it("has exactly one overdue unpaid invoice (Sharma Traders)", async () => {
    const overdue = await Invoice.find({ status: "unpaid", dueAt: { $lt: new Date() } }).lean();
    expect(overdue.map((i) => i.customer)).toEqual(["Sharma Traders"]);
  });

  it("has several new enquiries asking about Sunday", async () => {
    const sunday = await Enquiry.find({ status: "new", message: /sunday/i }).lean();
    expect(sunday.length).toBeGreaterThanOrEqual(3);
  });

  it("shows kaju katli selling more this week than last week", async () => {
    const weekAgo = new Date(Date.now() - 7 * 86_400_000);
    const sum = async (match: object) =>
      (await Sale.aggregate([{ $match: { item: "Kaju Katli", ...match } }, { $group: { _id: null, qty: { $sum: "$qty" } } }]))[0]?.qty ?? 0;
    const thisWeek = await sum({ date: { $gte: weekAgo } });
    const lastWeek = await sum({ date: { $lt: weekAgo } });
    expect(thisWeek).toBeGreaterThan(lastWeek * 1.2);
  });

  it("sales cover the last 14 days for all 5 items", async () => {
    expect(seedSales).toHaveLength(14 * 5);
    expect(new Set(seedSales.map((s) => s.item)).size).toBe(5);
    expect(seedSales.every((s) => s.qty > 0 && s.amount > 0)).toBe(true);
  });
});
