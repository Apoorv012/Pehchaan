import "server-only";
import { db } from "@/lib/db/mongo";
import { Business, type BusinessDoc } from "@/lib/db/models";

/** Plain-object business read. Callers render dynamically (see app routes: connection() + Suspense). */
export async function getBusinessBySlug(slug: string): Promise<BusinessDoc | null> {
  await db();
  const b = await Business.findOne({ slug }).lean<BusinessDoc>();
  return b ? JSON.parse(JSON.stringify(b)) : null; // strip ObjectIds/Dates for client components
}
