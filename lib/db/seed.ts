import { readFile } from "node:fs/promises";
import path from "node:path";
import { seedEnquiries, seedInvoices, seedSales } from "@/seed/ops";
import { seedProfile } from "@/seed/profile";
import { seedSiteDocs, seedTraditional } from "@/seed/sitedocs";
import type { BusinessProfile } from "@/lib/profile/schema";
import type { Types } from "mongoose";
import { AgentCard, Business, CopilotLog, Enquiry, Invoice, Photo, Sale } from "./models";

export const DEMO_SLUG = "meera-sweets";

/** Anyone can change the demo shop. Once it has sat edited and untouched this long, the next visitor gets it fresh. */
const DEMO_IDLE_MS = 30 * 60_000;

/** seed/photos (credits in seed/photos/CREDITS.md): shop photos in slot order, then one per item. */
const SHOP_PHOTOS = ["shop-0-main", "shop-1-story", "shop-2-gallery", "shop-3-gallery"];
const ITEM_PHOTOS: Record<string, string> = {
  o1: "o1-kaju-katli",
  o2: "o2-ghevar",
  o3: "o3-motichoor-ladoo",
  o4: "o4-rasmalai",
  o5: "o5-mawa-kachori",
  o6: "o6-gift-boxes",
};

/**
 * Create the demo business (already published, with its 3 versions and ERP-style data)
 * if it isn't there. Idempotent. Called once per process by db(); must not call db().
 */
export async function ensureSeed(): Promise<void> {
  if (await Business.exists({ slug: DEMO_SLUG })) return;
  await resetDemo();
}

/**
 * Put the demo shop back if a visitor changed it and then left it alone for a while, so the next
 * person (a reviewer, say) never lands on someone else's half-finished edits. Edits made in the
 * last half hour stay, so a walkthrough in progress isn't wiped. Callers must have awaited db().
 */
export async function freshenDemo(): Promise<void> {
  const demo = await Business.findOne({ slug: DEMO_SLUG }, { createdAt: 1, updatedAt: 1 }).lean<{ createdAt: Date; updatedAt: Date }>();
  if (!demo) return resetDemo();
  const edited = +new Date(demo.updatedAt) - +new Date(demo.createdAt) > 5_000;
  if (edited && Date.now() - +new Date(demo.updatedAt) > DEMO_IDLE_MS) await resetDemo();
}

/** Wipe and recreate the demo business. Used by `npm run seed`, the dashboard "Reset demo" button and freshenDemo. */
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
      Photo.deleteMany({ business: businessId }),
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
  const profile = await withPhotos(businessId, seedProfile);
  await Promise.all([
    // updatedAt kept equal to createdAt: "not edited yet", as far as freshenDemo is concerned.
    Business.updateOne({ _id: businessId }, { $set: { "profile.photos": profile.photos, "profile.offerings": profile.offerings } }, { timestamps: false }),
    Enquiry.insertMany(seedEnquiries.map((e) => ({ ...e, businessId }))),
    Invoice.insertMany(seedInvoices.map((i) => ({ ...i, businessId }))),
    Sale.insertMany(seedSales.map((s) => ({ ...s, businessId }))),
  ]);
}

/** Store the demo photos for this business and point the profile at them. Missing files are skipped. */
async function withPhotos(business: Types.ObjectId, profile: BusinessProfile): Promise<Pick<BusinessProfile, "photos" | "offerings">> {
  const dir = path.join(process.cwd(), "seed", "photos");
  const store = async (name: string): Promise<string> => {
    try {
      const data = await readFile(path.join(dir, `${name}.jpg`));
      const doc = await Photo.create({ business, data, mime: "image/jpeg", bytes: data.length });
      return `/api/photo/${doc._id}`;
    } catch {
      return "";
    }
  };
  const photos = await Promise.all(SHOP_PHOTOS.map(store));
  const offerings = await Promise.all(
    profile.offerings.map(async (o) => {
      const url = ITEM_PHOTOS[o.id] ? await store(ITEM_PHOTOS[o.id]) : "";
      return url ? { ...o, photo: url } : o;
    }),
  );
  while (photos.length && !photos.at(-1)) photos.pop();
  return { photos, offerings };
}
