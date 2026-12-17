import { MAX_AUDIO_BYTES, transcribe, VoiceUnavailable } from "@/lib/voice/sarvam";

/** POST multipart { audio } → { text }. 503 means "use the browser's own speech instead". */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) return Response.json({ error: "No audio" }, { status: 400 });
  if (audio.size > MAX_AUDIO_BYTES) return Response.json({ error: "Recording too long" }, { status: 413 });
  try {
    return Response.json(await transcribe(audio));
  } catch (e) {
    const reason = e instanceof VoiceUnavailable ? e.reason : "api-error";
    if (reason !== "no-key") console.warn("[stt]", (e as Error).message);
    return Response.json({ error: reason }, { status: 503 });
  }
}
