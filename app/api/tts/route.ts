import { forward } from "@/lib/backend/client";

/** POST { text, lang } → audio/mpeg. Sarvam runs on the backend; 503 means "use the browser's own speech". */
export async function POST(req: Request) {
  return forward(req, "/tts");
}
