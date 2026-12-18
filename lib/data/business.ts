import "server-only";
import { backend } from "@/lib/backend/client";
import type { BusinessDoc } from "@/lib/db/models";

/** Plain-object business read. Callers render dynamically (see app routes: connection() + Suspense). */
export async function getBusinessBySlug(slug: string): Promise<BusinessDoc | null> {
  return backend("getBusinessBySlug", slug);
}
