import { seedEnquiries, seedInvoices, seedSales } from "@/seed/ops";
import { seedProfile } from "@/seed/profile";
import { seedSiteDocs, seedTraditional } from "@/seed/sitedocs";
import { AgentCard, Business, CopilotLog, Enquiry, Invoice, Sale } from "./models";

export const DEMO_SLUG = "meera-sweets";

/**
 * Create the demo business (already published, with its 3 versions and ERP-style data)
 * if it isn't there. Idempotent. Called once per process by db(); must not call db().
 */
export async function ensureSeed(): Promise<void> {
  if (await Business.exists({ slug: DEMO_SLUG })) return;
  await resetDemo();
}

/** Wipe and recreate the demo business. Used by `npm run seed` and the dashboard "Reset demo" button. */
export async function resetDemo(): Promise<void> {
  const existing = await Business.findOne({ slug: DEMO_SLUG }).lean();
  if (existing) {
    const businessId = existing._id;
    await Promise.all([
      Enquiry.deleteMany({ businessId }),
      Invoice.deleteMany({ businessId }),
      Sale.deleteMany({ businessId }),
      AgentCard.deleteMany({ businessId }),
      CopilotLog.deleteMany({ businessId }),
      Business.deleteOne({ _id: businessId }),
    ]);
  }
  const biz = await Business.create({
    slug: DEMO_SLUG,
    status: "published",
    isDemo: true,
    profile: seedProfile,
    versions: seedSiteDocs,
    picks: { base: 0, sections: {}, theme: 0 },
    site: seedTraditional,
    publishedAt: new Date(),
  });
  const businessId = biz._id;
  await Promise.all([
    Enquiry.insertMany(seedEnquiries.map((e) => ({ ...e, businessId }))),
    Invoice.insertMany(seedInvoices.map((i) => ({ ...i, businessId }))),
    Sale.insertMany(seedSales.map((s) => ({ ...s, businessId }))),
  ]);
}
