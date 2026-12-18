import { forward } from "@/lib/backend/client";

/** A stored photo, from the backend. Photos never change (a new upload gets a new id), so browsers keep them. */
export async function GET(req: Request, ctx: RouteContext<"/api/photo/[id]">) {
  const { id } = await ctx.params;
  if (!/^[a-f0-9]{24}$/.test(id)) return new Response("Not found", { status: 404 });
  return forward(req, `/photo/${id}`, { anonymous: true });
}
