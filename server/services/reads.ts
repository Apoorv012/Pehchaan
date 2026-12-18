import "server-only";
import { isValidObjectId } from "mongoose";
import { loginCode } from "@/lib/auth/token";
import { db } from "@/lib/db/mongo";
import { Account, Business, Enquiry, Invoice, type BusinessDoc } from "@/lib/db/models";
import { DEMO_SLUG, freshenDemo } from "@/lib/db/seed";
import { voiceEnabled } from "@/lib/voice/sarvam";
import type { Ctx } from "../ctx";

/**
 * Reads for pages. Who may *see* a page is decided on the Vercel side (guardPage), which has the
 * owner id from these results; every write checks ownership here (assertCanEdit).
 * Results are plain JSON (ObjectIds and Dates become strings), as before.
 */

const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** One business by id, or null. */
export async function getBusiness(_ctx: Ctx, id: string): Promise<BusinessDoc | null> {
  if (!isValidObjectId(id)) return null;
  await db();
  const b = await Business.findById(id).lean<BusinessDoc>();
  return b ? plain(b) : null;
}

export async function getBusinessBySlug(_ctx: Ctx, slug: string): Promise<BusinessDoc | null> {
  await db();
  if (slug === DEMO_SLUG) await freshenDemo();
  const b = await Business.findOne({ slug: String(slug) }).lean<BusinessDoc>();
  return b ? plain(b) : null;
}

/** "demo" opens the seeded Meera Sweets shop; anything else must be a business id. */
async function resolveBusinessId(param: string): Promise<string | null> {
  await db();
  if (param === "demo") {
    await freshenDemo();
    const demo = await Business.findOne({ slug: DEMO_SLUG }, { _id: 1 }).lean<{ _id: unknown }>();
    return demo ? String(demo._id) : null;
  }
  return isValidObjectId(param) ? param : null;
}

export type DashboardStats = { newEnquiries: number; unpaidCount: number; unpaidTotal: number; overdueCount: number };

export async function getDashboard(_ctx: Ctx, param: string): Promise<{ biz: BusinessDoc; stats: DashboardStats } | null> {
  const id = await resolveBusinessId(param);
  if (!id) return null;
  const biz = await Business.findById(id).lean<BusinessDoc>();
  if (!biz) return null;
  const now = new Date();
  const [newEnquiries, unpaid] = await Promise.all([
    Enquiry.countDocuments({ businessId: id, status: "new" }),
    Invoice.find({ businessId: id, status: "unpaid" }, { amount: 1, dueAt: 1 }).lean<{ amount: number; dueAt: Date }[]>(),
  ]);
  return {
    biz: plain(biz),
    stats: {
      newEnquiries,
      unpaidCount: unpaid.length,
      unpaidTotal: unpaid.reduce((s, i) => s + (i.amount ?? 0), 0),
      overdueCount: unpaid.filter((i) => i.dueAt && new Date(i.dueAt) < now).length,
    },
  };
}

export type SiteListItem = Pick<BusinessDoc, "_id" | "slug" | "status" | "profile"> & { updatedAt: string };

/** The logged-in owner's websites, newest change first. */
export async function listSites(ctx: Ctx): Promise<{ phone?: string; sites: SiteListItem[] }> {
  if (!ctx.accountId) return { sites: [] };
  await db();
  const [account, sites] = await Promise.all([
    Account.findById(ctx.accountId, { phone: 1 }).lean<{ phone?: string }>(),
    Business.find({ owner: ctx.accountId }, { slug: 1, status: 1, "profile.name": 1, "profile.category": 1, updatedAt: 1 }).sort({ updatedAt: -1 }).lean(),
  ]);
  return plain({ phone: account?.phone, sites: sites as unknown as SiteListItem[] });
}

/** What the browser needs to know about the backend's setup. Keys stay here; only yes/no leaves. */
export async function config(): Promise<{ voice: boolean; demoCode: string }> {
  return { voice: voiceEnabled(), demoCode: loginCode() };
}
