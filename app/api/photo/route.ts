import { forward } from "@/lib/backend/client";

/** POST multipart { business, photo } → { url }. Stored by the backend; the owner check happens there. */
export async function POST(req: Request) {
  return forward(req, "/photo");
}
