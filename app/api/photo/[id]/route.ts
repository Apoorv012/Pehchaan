import { isValidObjectId } from "mongoose";
import { db } from "@/lib/db/mongo";
import { Photo } from "@/lib/db/models";

/** A stored photo. Photos never change (a new upload gets a new id), so browsers may keep them forever. */
export async function GET(_req: Request, ctx: RouteContext<"/api/photo/[id]">) {
  const { id } = await ctx.params;
  if (!isValidObjectId(id)) return new Response("Not found", { status: 404 });
  await db();
  const photo = await Photo.findById(id, { data: 1, mime: 1 }).lean();
  if (!photo) return new Response("Not found", { status: 404 });
  const bytes = photo.data instanceof Buffer ? photo.data : Buffer.from((photo.data as unknown as { buffer: ArrayBuffer }).buffer);
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": photo.mime, "Cache-Control": "public, max-age=31536000, immutable" } });
}
