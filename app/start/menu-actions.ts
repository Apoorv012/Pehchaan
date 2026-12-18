"use server";

import { redirect } from "next/navigation";
import { backend } from "@/lib/backend/client";
import type { MenuItem } from "@/lib/menu/items";

/** Save the list the owner confirmed as their offerings, then go to the Look step. */
export async function saveMenu(id: string, items: MenuItem[]): Promise<{ error: string } | void> {
  const r = await backend("saveMenu", id, items);
  if ("redirect" in r) redirect(r.redirect);
  return r;
}
