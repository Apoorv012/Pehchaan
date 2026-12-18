import { forward } from "@/lib/backend/client";

/** POST multipart (kind=photo|link|text, …) → { ok, traits } | { ok: false, reason }. Runs on the backend. */
export async function POST(req: Request) {
  return forward(req, "/extract/style");
}
