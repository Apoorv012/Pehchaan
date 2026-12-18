import "server-only";
import { backend } from "@/lib/backend/client";
import type { BusinessDoc } from "@/lib/db/models";
import type { DashboardStats } from "@/server/services/reads";

export type { DashboardStats };

/** The owner's dashboard is at /dashboard/<business id>; "demo" opens the seeded Meera Sweets shop. */
export async function getDashboard(param: string): Promise<{ biz: BusinessDoc; stats: DashboardStats } | null> {
  return backend("getDashboard", param);
}
