"use server";

import { assertCanEdit } from "@/lib/auth/owner";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Business } from "@/lib/db/models";
import { getOnboarding } from "@/lib/data/onboarding";
import { itemsToOfferings, MenuItemSchema, type MenuItem } from "@/lib/menu/items";
import { advance, stepPath } from "@/lib/onboarding/steps";

const ItemsSchema = z.array(MenuItemSchema).max(100);

/** Save the list the owner confirmed as their offerings, then go to the Look step. */
export async function saveMenu(id: string, items: MenuItem[]): Promise<{ error: string } | void> {
  await assertCanEdit(id);
  const parsed = ItemsSchema.safeParse(items.filter((i) => i.name?.trim()));
  if (!parsed.success) return { error: z.prettifyError(parsed.error) };
  const biz = await getOnboarding(id);
  if (!biz) return { error: "Business not found" };
  const offerings = itemsToOfferings(parsed.data, biz.profile.offerings);
  await Business.updateOne({ _id: id }, { $set: { "profile.offerings": offerings, status: advance(biz.status, "menu") } });
  redirect(stepPath(id, "look"));
}
