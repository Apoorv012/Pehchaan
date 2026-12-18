import { forward } from "@/lib/backend/client";

/**
 * POST multipart (kind=photo|text|link, …) → ExtractResult. Gemini runs on the backend (server/routes.ts).
 * A route handler, not a server action, because photos exceed the action body limit.
 */
export async function POST(req: Request) {
  return forward(req, "/extract/menu");
}
