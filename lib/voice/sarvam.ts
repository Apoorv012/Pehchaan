import "server-only";
import type { Lang } from "@/lib/i18n";
import { TTS_MODEL, TTS_PACE, TTS_SPEAKER, voiceKey } from "./config";

/**
 * Sarvam AI speech, for Indian languages and accents (and Hinglish) where browser speech is weak.
 * Docs: https://docs.sarvam.ai/api-reference-docs/speech-to-text/transcribe and .../text-to-speech/convert
 */

const BASE = "https://api.sarvam.ai";
export const STT_MODEL = "saaras:v4";
export { TTS_MODEL, TTS_SPEAKER };
export const MAX_TTS_CHARS = 2500;
export const MAX_AUDIO_BYTES = 5 * 1024 * 1024; // ~30 s of browser opus is far smaller

const LANG_CODE: Record<Lang, string> = { en: "en-IN", hi: "hi-IN" };

export class VoiceUnavailable extends Error {
  constructor(
    public reason: "no-key" | "api-error" | "timeout",
    message: string,
  ) {
    super(message);
  }
}

const key = () => process.env.SARVAM_API_KEY?.trim() || "";
export const voiceEnabled = () => key().length > 0;

async function call(path: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  if (!voiceEnabled()) throw new VoiceUnavailable("no-key", "SARVAM_API_KEY is not set");
  try {
    const res = await fetch(BASE + path, { ...init, headers: { ...init.headers, "api-subscription-key": key() }, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new VoiceUnavailable("api-error", `Sarvam ${path} ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return res;
  } catch (e) {
    if (e instanceof VoiceUnavailable) throw e;
    if ((e as Error).name === "TimeoutError") throw new VoiceUnavailable("timeout", `Sarvam ${path} timed out`);
    throw new VoiceUnavailable("api-error", (e as Error).message);
  }
}

/** File extension for a recording's MIME type ("audio/webm;codecs=opus" → "webm"). */
export function audioExt(type: string): string {
  const t = type.split(";")[0].trim().toLowerCase();
  const map: Record<string, string> = { "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/aac": "aac", "audio/mpeg": "mp3", "audio/wav": "wav", "audio/x-wav": "wav" };
  return map[t] ?? "webm";
}

/**
 * Speech → text. The owner may answer in Hindi, English or a mix, whatever the app language,
 * so we let Sarvam detect it ("unknown") and use codemix mode so Hinglish stays natural.
 */
export async function transcribe(audio: Blob): Promise<{ text: string; language?: string }> {
  const form = new FormData();
  // Sarvam checks the MIME type and refuses parameters: "audio/webm;codecs=opus" → 400, "audio/webm" is fine.
  const bare = new Blob([audio], { type: audio.type.split(";")[0].trim() || "audio/webm" });
  form.set("file", bare, `answer.${audioExt(audio.type)}`);
  form.set("model", STT_MODEL);
  form.set("mode", "codemix");
  form.set("language_code", "unknown");
  const res = await call("/speech-to-text", { method: "POST", body: form }, 20_000);
  const json = (await res.json()) as { transcript?: string; language_code?: string | null };
  return { text: (json.transcript ?? "").trim(), language: json.language_code ?? undefined };
}

/**
 * Recently spoken clips, so "say it again" and lines repeated across owners don't cost another call.
 * Per server instance; the fixed interview questions don't reach here at all (they're static files).
 */
const MAX_CACHED = 200;
const ttsCache = new Map<string, Uint8Array>();
export const clearTtsCache = () => ttsCache.clear();

/** Text → MP3 bytes, in the app language's voice. */
export async function speak(text: string, lang: Lang): Promise<Uint8Array> {
  const key = voiceKey(text, lang);
  const hit = ttsCache.get(key);
  if (hit) {
    ttsCache.delete(key); // move to newest
    ttsCache.set(key, hit);
    return hit;
  }
  const mp3 = await synthesise(text, lang);
  ttsCache.set(key, mp3);
  if (ttsCache.size > MAX_CACHED) ttsCache.delete(ttsCache.keys().next().value!);
  return mp3;
}

async function synthesise(text: string, lang: Lang): Promise<Uint8Array> {
  const res = await call(
    "/text-to-speech",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        text: text.slice(0, MAX_TTS_CHARS),
        language_code: LANG_CODE[lang],
        model: TTS_MODEL,
        speaker: TTS_SPEAKER,
        pace: TTS_PACE,
        output_audio_codec: "mp3",
        speech_sample_rate: 24000,
      }),
    },
    15_000,
  );
  const json = (await res.json()) as { audios?: string[] };
  if (!json.audios?.length) throw new VoiceUnavailable("api-error", "Sarvam returned no audio");
  return Uint8Array.from(Buffer.from(json.audios.join(""), "base64"));
}
