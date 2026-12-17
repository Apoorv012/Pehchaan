import { z } from "zod";
import { MAX_TTS_CHARS, speak, VoiceUnavailable } from "@/lib/voice/sarvam";

const Body = z.object({ text: z.string().trim().min(1).max(MAX_TTS_CHARS), lang: z.enum(["en", "hi"]) });

/** POST { text, lang } → audio/mpeg. 503 means "use the browser's own speech instead". */
export async function POST(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: z.prettifyError(body.error) }, { status: 400 });
  try {
    const mp3 = await speak(body.data.text, body.data.lang);
    return new Response(mp3 as BodyInit, { headers: { "content-type": "audio/mpeg", "cache-control": "private, max-age=86400" } });
  } catch (e) {
    const reason = e instanceof VoiceUnavailable ? e.reason : "api-error";
    if (reason !== "no-key") console.warn("[tts]", (e as Error).message);
    return Response.json({ error: reason }, { status: 503 });
  }
}
