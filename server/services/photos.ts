import "server-only";
import { z } from "zod";
import { db } from "@/lib/db/mongo";
import { Business } from "@/lib/db/models";
import { MAX_SHOP_PHOTOS, PHOTO_URL } from "@/lib/photos";
import type { BusinessProfile } from "@/lib/profile/schema";
import { assertCanEdit, type Ctx } from "../ctx";

const Url = z.string().regex(PHOTO_URL).nullable();

/**
 * Shop photos are a list: 0 is the main photo (top of the site), 1 the story photo, the rest the gallery.
 * Setting a slot past the end fills the gap with "" (an empty slot shows the placeholder).
 */
export async function setShopPhoto(ctx: Ctx, id: string, slot: number, url: string | null): Promise<{ ok: boolean; photos?: string[] }> {
  await assertCanEdit(ctx, id);
  if (!Number.isInteger(slot) || slot < 0 || slot >= MAX_SHOP_PHOTOS || !Url.safeParse(url).success) return { ok: false };
  await db();
  const biz = await Business.findById(id, { "profile.photos": 1 }).lean<{ profile: Pick<BusinessProfile, "photos"> }>();
  if (!biz) return { ok: false };
  const photos = [...(biz.profile.photos ?? [])];
  while (photos.length <= slot) photos.push("");
  photos[slot] = url ?? "";
  while (photos.length && !photos.at(-1)) photos.pop();
  await Business.updateOne({ _id: id }, { $set: { "profile.photos": photos } });
  return { ok: true, photos };
}

/** Set or clear one item's photo, straight away (from the site preview or the menu). */
export async function setItemPhoto(ctx: Ctx, id: string, itemId: string, url: string | null): Promise<{ ok: boolean }> {
  await assertCanEdit(ctx, id);
  if (!/^o\d+$/.test(String(itemId)) || !Url.safeParse(url).success) return { ok: false };
  await db();
  const res = await Business.updateOne({ _id: id, "profile.offerings.id": itemId }, url ? { $set: { "profile.offerings.$.photo": url } } : { $unset: { "profile.offerings.$.photo": "" } });
  return { ok: res.matchedCount === 1 };
}
