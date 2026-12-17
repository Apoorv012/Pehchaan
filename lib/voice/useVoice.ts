"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n";
import { staticVoiceUrl } from "./config";

/**
 * Voice in the browser, shared by the interview and (later) the co-pilot.
 * - listen(): records until the owner stops talking (silence detection), then transcribes.
 *   Uses Sarvam via /api/stt when the server has a key, else the browser's SpeechRecognition.
 * - say(): reads text aloud via /api/tts (Sarvam), else speechSynthesis.
 */

export type VoiceStatus = "idle" | "listening" | "transcribing" | "speaking";
export type ListenResult = { text: string } | { error: "not-heard" | "mic-blocked" | "unsupported" | "failed" };

const LOCALE: Record<Lang, string> = { en: "en-IN", hi: "hi-IN" };

// Silence detection, tuned for a phone held in a shop: some background noise, short answers.
const SPEECH_RMS = 0.025; // above this counts as speech
const END_SILENCE_MS = 1600; // stop this long after the owner goes quiet
const NO_SPEECH_MS = 8000; // nobody spoke: give up
const MAX_MS = 30_000; // Sarvam's sync endpoint is for clips under 30 s

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
function browserRecognition(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as (new () => SpeechRecognitionLike) | null;
}

export function voiceSupported(serverVoice: boolean): boolean {
  if (typeof window === "undefined") return false;
  return serverVoice ? typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia : !!browserRecognition();
}

export function useVoice(lang: Lang, serverVoice: boolean) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [level, setLevel] = useState(0); // 0..1 mic level, for the pulsing button
  const stopRef = useRef<(() => void) | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsCache = useRef(new Map<string, string>());
  const ttsServer = useRef(serverVoice);

  const stopSpeaking = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }, []);

  /** Stop recording early (the owner tapped the mic again); what was said still gets sent. */
  const stopListening = useCallback(() => stopRef.current?.(), []);

  useEffect(
    () => () => {
      stopRef.current?.();
      stopSpeaking();
    },
    [stopSpeaking],
  );

  /** Play a clip. Resolves true when it played (or autoplay was blocked), false if the file failed to load. */
  const play = useCallback(
    (url: string) =>
      new Promise<boolean>((resolve) => {
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = audio.onpause = () => resolve(true);
        audio.onerror = () => resolve(false);
        audio.play().catch((e: Error) => resolve(e.name === "NotAllowedError")); // autoplay blocked: the text is on screen anyway
      }),
    [],
  );

  /**
   * Read text aloud. Cheapest source first:
   * 1. a pre-recorded file for the fixed interview questions (public/voice, no API call),
   * 2. Sarvam via /api/tts for anything else (AI-written questions), remembered for this page,
   * 3. the browser's own voice when there's no Sarvam key or it fails.
   */
  const say = useCallback(
    async (text: string): Promise<void> => {
      stopSpeaking();
      if (!text.trim()) return;
      setStatus("speaking");
      try {
        const fixed = staticVoiceUrl(text, lang);
        if (fixed && (await play(fixed))) return;
        if (ttsServer.current) {
          let url = ttsCache.current.get(text);
          if (!url) {
            const res = await fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, lang }) });
            if (res.status === 503) ttsServer.current = false;
            if (res.ok) {
              url = URL.createObjectURL(await res.blob());
              ttsCache.current.set(text, url);
            }
          }
          if (url && (await play(url))) return;
        }
        if (typeof speechSynthesis === "undefined") return;
        await new Promise<void>((resolve) => {
          const u = new SpeechSynthesisUtterance(text);
          u.lang = LOCALE[lang];
          u.rate = 0.95;
          const v = speechSynthesis.getVoices().find((x) => x.lang === LOCALE[lang]) ?? speechSynthesis.getVoices().find((x) => x.lang.startsWith(lang));
          if (v) u.voice = v;
          u.onend = u.onerror = () => resolve();
          speechSynthesis.speak(u);
        });
      } finally {
        setStatus((s) => (s === "speaking" ? "idle" : s));
      }
    },
    [lang, play, stopSpeaking],
  );

  const listenBrowser = useCallback(
    (): Promise<ListenResult> =>
      new Promise((resolve) => {
        const Rec = browserRecognition();
        if (!Rec) return resolve({ error: "unsupported" });
        const rec = new Rec();
        rec.lang = LOCALE[lang];
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        let text = "";
        let err: ListenResult | null = null;
        rec.onresult = (e) => {
          text = Array.from(e.results)
            .map((r) => r[0]?.transcript ?? "")
            .join(" ")
            .trim();
        };
        rec.onerror = (e) => {
          err = { error: e.error === "not-allowed" ? "mic-blocked" : e.error === "no-speech" ? "not-heard" : "failed" };
        };
        rec.onend = () => {
          stopRef.current = null;
          resolve(text ? { text } : (err ?? { error: "not-heard" }));
        };
        stopRef.current = () => rec.stop();
        setStatus("listening");
        rec.start();
      }),
    [lang],
  );

  const listenSarvam = useCallback(async (): Promise<ListenResult> => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      return { error: "mic-blocked" };
    }
    const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);

    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const buf = new Float32Array(analyser.fftSize);

    const heard = await new Promise<boolean>((resolve) => {
      const started = performance.now();
      let speechMs = 0;
      let lastLoud = 0;
      let spoke = false;
      let last = started;
      const finish = () => {
        clearInterval(timer);
        stopRef.current = null;
        resolve(spoke);
      };
      const timer = setInterval(() => {
        const now = performance.now();
        analyser.getFloatTimeDomainData(buf);
        const rms = Math.sqrt(buf.reduce((s, x) => s + x * x, 0) / buf.length);
        setLevel(Math.min(1, rms / 0.15));
        if (rms > SPEECH_RMS) {
          speechMs += now - last;
          lastLoud = now;
          if (speechMs > 250) spoke = true;
        }
        last = now;
        if ((spoke && now - lastLoud > END_SILENCE_MS) || (!spoke && now - started > NO_SPEECH_MS) || now - started > MAX_MS) finish();
      }, 100);
      stopRef.current = () => {
        spoke = spoke || speechMs > 0;
        finish();
      };
      setStatus("listening");
      rec.start(250);
    });

    await new Promise<void>((resolve) => {
      rec.onstop = () => resolve();
      rec.stop();
    });
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
    setLevel(0);
    if (!heard || !chunks.length) return { error: "not-heard" };

    setStatus("transcribing");
    const form = new FormData();
    form.set("audio", new Blob(chunks, { type: rec.mimeType || mime }));
    try {
      const res = await fetch("/api/stt", { method: "POST", body: form });
      if (!res.ok) return { error: "failed" };
      const { text } = (await res.json()) as { text: string };
      return text ? { text } : { error: "not-heard" };
    } catch {
      return { error: "failed" };
    }
  }, []);

  const listen = useCallback(async (): Promise<ListenResult> => {
    stopSpeaking();
    try {
      return await (serverVoice ? listenSarvam() : listenBrowser());
    } finally {
      setStatus("idle");
    }
  }, [serverVoice, listenSarvam, listenBrowser, stopSpeaking]);

  return { status, level, listen, stopListening, say, stopSpeaking };
}
