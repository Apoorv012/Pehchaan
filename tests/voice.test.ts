import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { audioExt, speak, transcribe, voiceEnabled, VoiceUnavailable, STT_MODEL, TTS_MODEL } = await import("@/lib/voice/sarvam");
const routes = await import("@/server/routes");
const stt = { POST: (req: Request) => routes.stt(req, { accountId: null }) };
const tts = { POST: (req: Request) => routes.tts(req, { accountId: null }) };

const fetchMock = vi.fn();

beforeEach(async () => {
  (await import("@/lib/voice/sarvam")).clearTtsCache();
  process.env.SARVAM_API_KEY = "test-key";
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const audio = () => new Blob([new Uint8Array([1, 2, 3])], { type: "audio/webm;codecs=opus" });
const ttsReq = (body: unknown) => new Request("http://x/api/tts", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const sttReq = (blob?: Blob) => {
  const form = new FormData();
  if (blob) form.set("audio", blob);
  return new Request("http://x/api/stt", { method: "POST", body: form });
};

describe("sarvam client", () => {
  it("is off without a key", () => {
    process.env.SARVAM_API_KEY = "  ";
    expect(voiceEnabled()).toBe(false);
  });

  it("maps recording types to file extensions", () => {
    expect(audioExt("audio/webm;codecs=opus")).toBe("webm");
    expect(audioExt("audio/mp4")).toBe("m4a");
    expect(audioExt("audio/mpeg")).toBe("mp3");
    expect(audioExt("")).toBe("webm");
  });

  it("transcribes with auto-detected language in codemix mode", async () => {
    fetchMock.mockResolvedValue(Response.json({ request_id: "r", transcript: " शादी की शेरवानी special है ", language_code: "hi-IN" }));
    const out = await transcribe(audio());
    expect(out).toEqual({ text: "शादी की शेरवानी special है", language: "hi-IN" });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.sarvam.ai/speech-to-text");
    expect(init.headers["api-subscription-key"]).toBe("test-key");
    const form = init.body as FormData;
    expect(form.get("model")).toBe(STT_MODEL);
    expect(form.get("mode")).toBe("codemix");
    expect(form.get("language_code")).toBe("unknown");
    expect((form.get("file") as File).name).toBe("answer.webm");
  });

  it("speaks in the app language and returns the decoded audio", async () => {
    fetchMock.mockResolvedValue(Response.json({ audios: [Buffer.from("ID3audio").toString("base64")] }));
    const bytes = await speak("आपकी दुकान कब खुली रहती है?", "hi");
    expect(Buffer.from(bytes).toString()).toBe("ID3audio");
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toMatchObject({ language_code: "hi-IN", model: TTS_MODEL, output_audio_codec: "mp3" });
  });

  it("turns API errors and missing keys into VoiceUnavailable", async () => {
    fetchMock.mockResolvedValue(new Response("bad speaker", { status: 400 }));
    await expect(speak("hi", "en")).rejects.toMatchObject({ reason: "api-error" });
    process.env.SARVAM_API_KEY = "";
    await expect(transcribe(audio())).rejects.toBeInstanceOf(VoiceUnavailable);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("/api/tts", () => {
  it("returns mp3 audio", async () => {
    fetchMock.mockResolvedValue(Response.json({ audios: [Buffer.from("mp3").toString("base64")] }));
    const res = await tts.POST(ttsReq({ text: "Hello", lang: "en" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/mpeg");
    expect(await res.text()).toBe("mp3");
  });

  it("rejects bad input", async () => {
    expect((await tts.POST(ttsReq({ text: "", lang: "fr" }))).status).toBe(400);
    expect((await tts.POST(ttsReq({ text: "x".repeat(3000), lang: "en" }))).status).toBe(400);
  });

  it("answers 503 without a key so the browser can fall back", async () => {
    process.env.SARVAM_API_KEY = "";
    const res = await tts.POST(ttsReq({ text: "Hello", lang: "en" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "no-key" });
  });
});

describe("/api/stt", () => {
  it("returns the transcript", async () => {
    fetchMock.mockResolvedValue(Response.json({ transcript: "since 1998", language_code: "en-IN" }));
    const res = await stt.POST(sttReq(audio()));
    expect(await res.json()).toEqual({ text: "since 1998", language: "en-IN" });
  });

  it("rejects missing and oversized audio", async () => {
    expect((await stt.POST(sttReq())).status).toBe(400);
    expect((await stt.POST(sttReq(new Blob([new Uint8Array(6 * 1024 * 1024)])))).status).toBe(413);
  });

  it("answers 503 when Sarvam fails", async () => {
    fetchMock.mockRejectedValue(new Error("network down"));
    expect((await stt.POST(sttReq(audio()))).status).toBe(503);
  });
});

describe("saved voice lines", async () => {
  const { existsSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { fixedLines, staticVoiceUrl, voiceKey } = await import("@/lib/voice/config");
  const { SLOTS } = await import("@/lib/interview/slots");
  const { clearTtsCache } = await import("@/lib/voice/sarvam");

  it("every scripted question has a pre-recorded file (run `npm run voice` if this fails)", () => {
    for (const { text, lang } of fixedLines()) {
      const url = staticVoiceUrl(text, lang)!;
      expect(url).toMatch(/^\/voice\/\w+\.mp3$/);
      expect(existsSync(join(process.cwd(), "public", url))).toBe(true);
    }
  });

  it("only the fixed lines are pre-recorded; AI-written questions are not", () => {
    expect(staticVoiceUrl(SLOTS.since.question.hi, "hi")).not.toBeNull();
    expect(staticVoiceUrl("Since 1998! What makes people come back to you?", "en")).toBeNull();
    expect(staticVoiceUrl(SLOTS.since.question.hi, "en")).toBeNull(); // same words, other voice settings
  });

  it("the key changes with the words or language, not with surrounding spaces", () => {
    expect(voiceKey(" Hello ", "en")).toBe(voiceKey("Hello", "en"));
    expect(voiceKey("Hello", "en")).not.toBe(voiceKey("Hello", "hi"));
    expect(voiceKey("Hello", "en")).not.toBe(voiceKey("Hello!", "en"));
  });

  it("the server remembers recent clips, so repeats cost no API call", async () => {
    clearTtsCache();
    fetchMock.mockImplementation(async () => Response.json({ audios: [Buffer.from("mp3").toString("base64")] }));
    await speak("Since 1998! What makes people come back?", "en");
    await speak("Since 1998! What makes people come back?", "en");
    await speak("Since 1998! What makes people come back?", "hi");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
