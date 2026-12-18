"use client";

import { resizeImage } from "./resizeImage";

/** Resize in the browser, then store. Returns the photo's URL, or null if it failed. */
export async function uploadPhoto(businessId: string, file: File): Promise<string | null> {
  try {
    const blob = await resizeImage(file, 1600, 0.82);
    const form = new FormData();
    form.set("business", businessId);
    form.set("photo", new File([blob], "photo.jpg", { type: "image/jpeg" }));
    const res = await fetch("/api/photo", { method: "POST", body: form });
    if (!res.ok) return null;
    return ((await res.json()) as { url: string }).url;
  } catch {
    return null;
  }
}
