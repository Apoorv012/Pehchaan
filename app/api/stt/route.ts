import { forward } from "@/lib/backend/client";

/** POST multipart { audio } → { text }. Sarvam runs on the backend; 503 means "use the browser's own speech". */
export async function POST(req: Request) {
  return forward(req, "/stt");
}
