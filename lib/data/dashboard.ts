import "server-only";
import { isValidObjectId } from "mongoose";
import { db } from "@/lib/db/mongo";
import { Business, Enquiry, Invoice, type BusinessDoc } from "@/lib/db/models";
import { DEMO_SLUG } from "@/lib/db/seed";

/**
 * The owner's dashboard is at /dashboard/<business id>. There are no accounts yet: the id is a long
 * unguessable link, like a magic link without the email. "demo" opens the seeded Meera Sweets shop.
 */
export async function resolveBusinessId(param: string): Promise<string | null> {
  await db();
  if (param === "demo") {
    const demo = await Business.findOne({ slug: DEMO_SLUG }, { _id: 1 }).lean<{ _id: unknown }>();
    return demo ? String(demo._id) : null;
  }
  return isValidObjectId(param) ? param : null;
}

export type DashboardStats = { newEnquiries: number; unpaidCount: number; unpaidTotal: number; overdueCount: number };

export async function getDashboard(param: string): Promise<{ biz: BusinessDoc; stats: DashboardStats } | null> {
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
    biz: JSON.parse(JSON.stringify(biz)),
    stats: {
      newEnquiries,
      unpaidCount: unpaid.length,
      unpaidTotal: unpaid.reduce((s, i) => s + (i.amount ?? 0), 0),
      overdueCount: unpaid.filter((i) => i.dueAt && new Date(i.dueAt) < now).length,
    },
  };
}
