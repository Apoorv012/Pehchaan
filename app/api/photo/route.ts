import { isValidObjectId } from "mongoose";
import { canEdit } from "@/lib/auth/owner";
import { db } from "@/lib/db/mongo";
import { Photo } from "@/lib/db/models";
import { MAX_PHOTO_BYTES, MAX_PHOTOS_PER_SHOP, PHOTO_TYPES } from "@/lib/photos";

/** POST multipart { business, photo } → { url }. The photo is already resized in the browser. */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const business = String(form?.get("business") ?? "");
  const file = form?.get("photo");
  if (!isValidObjectId(business)) return Response.json({ error: "bad-business" }, { status: 400 });
  if (!(file instanceof Blob) || file.size === 0) return Response.json({ error: "no-photo" }, { status: 400 });
  if (!PHOTO_TYPES.includes(file.type)) return Response.json({ error: "not-a-photo" }, { status: 415 });
  if (file.size > MAX_PHOTO_BYTES) return Response.json({ error: "too-big" }, { status: 413 });
  await db();
  if (!(await canEdit(business))) return Response.json({ error: "not-allowed" }, { status: 403 });
  if ((await Photo.countDocuments({ business })) >= MAX_PHOTOS_PER_SHOP) return Response.json({ error: "too-many" }, { status: 429 });
  const data = Buffer.from(await file.arrayBuffer());
  const photo = await Photo.create({ business, data, mime: file.type, bytes: data.length });
  return Response.json({ url: `/api/photo/${photo._id}` });
}
