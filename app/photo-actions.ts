"use server";

import { backend } from "@/lib/backend/client";

/** Shop photos: 0 is the main photo, 1 the story photo, the rest the gallery. */
export async function setShopPhoto(id: string, slot: number, url: string | null): Promise<{ ok: boolean; photos?: string[] }> {
  return backend("setShopPhoto", id, slot, url);
}

/** Set or clear one item's photo, straight away (from the site preview or the menu). */
export async function setItemPhoto(id: string, itemId: string, url: string | null): Promise<{ ok: boolean }> {
  return backend("setItemPhoto", id, itemId, url);
}
