"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { answerTalk, finishTalk, redoTalkSlot, type TalkState } from "@/app/start/talk-actions";
import { strings, type Lang } from "@/lib/i18n";
import { understoodFacts, type Answer, type Turn } from "@/lib/interview/machine";
import { REQUIRED_TALK, slotFilled, TALK_SLOTS, type TalkSlot } from "@/lib/interview/slots";
import type { Hours } from "@/lib/profile/schema";
import { groupedHours } from "@/lib/site/helpers";
import { useVoice, voiceSupported, type ListenResult, type VoiceStatus } from "@/lib/voice/useVoice";
import { HoursPicker } from "./HoursPicker";

type Mode = Answer["mode"];
type Question = Extract<Turn, { role: "agent" }>;
type VoiceError = Extract<ListenResult, { error: string }>["error"];

const noopSubscribe = () => () => {};
const ERROR_KEY = { "not-heard": "notHeard", "mic-blocked": "micBlocked", unsupported: "unsupported", failed: "failed" } as const;

/**
 * The interview. Voice is the default: each question is read aloud, and once the owner has
 * answered by voice the mic opens by itself after the next question, like a phone call.
 * Typing and tapping are always one tap away.
 */
export function TalkChat({ id, lang, initial, serverVoice }: { id: string; lang: Lang; initial: TalkState; serverVoice: boolean }) {
  const t = strings(lang).talk;
  const [state, setState] = useState(initial);
  const [chosenMode, setMode] = useState<Mode>("voice");
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  const [voiceError, setVoiceError] = useState<VoiceError | null>(null);
  // The answer just sent, shown as the owner's bubble at once while the server thinks.
  const [outgoing, setOutgoing] = useState<{ text: string; mode: Mode } | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const handsFree = useRef(false); // true once the owner answers by voice; mic then reopens by itself

  // Server renders as if voice works; the browser corrects it after hydration.
  const canSpeak = useSyncExternalStore(noopSubscribe, () => voiceSupported(serverVoice), () => true);
  const mode: Mode = chosenMode === "voice" && !canSpeak ? "chat" : chosenMode;
  const voice = useVoice(lang, serverVoice);

  const question = [...state.turns].reverse().find((x): x is Question => x.role === "agent");
  const awaiting = !state.done && !!question && state.turns.at(-1)?.role === "agent";

  useEffect(() => {
    // Block body on purpose: newer browsers return a Promise from scrollIntoView, and an effect must not return one.
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [state.turns.length, state.done]);

  const send = useCallback(
    (a: Omit<Answer, "slot" | "mode">, as: Mode = mode) => {
      if (!question) return;
      setError(false);
      const shown = [a.text?.trim(), ...(a.values ?? [])].filter(Boolean).join(", ");
      setOutgoing(shown ? { text: shown, mode: as } : null);
      start(async () => {
        try {
          setState(await answerTalk(id, { ...a, slot: question.slot, mode: as }));
        } catch {
          setError(true);
        } finally {
          setOutgoing(null);
        }
      });
    },
    [id, mode, question],
  );

  const capture = useCallback(async () => {
    setVoiceError(null);
    const r = await voice.listen();
    if ("text" in r) {
      handsFree.current = true;
      send({ text: r.text }, "voice");
    } else {
      handsFree.current = false; // don't keep opening the mic on someone who isn't talking
      setVoiceError(r.error);
    }
  }, [voice, send]);

  // Read each new question aloud in voice mode; in a hands-free conversation, then listen.
  const asked = awaiting && question ? `${state.turns.length}:${question.text}` : null;
  const voiceRef = useRef({ voice, capture, question, mode });
  useEffect(() => {
    voiceRef.current = { voice, capture, question, mode };
  });
  useEffect(() => {
    const { voice: v, capture: listen, question: q, mode: m } = voiceRef.current;
    if (!asked || !q || m !== "voice") return;
    let cancelled = false;
    void v.say(q.text).then(() => {
      if (!cancelled && handsFree.current && q.kind !== "hours") void listen();
    });
    return () => {
      cancelled = true;
      v.stopSpeaking();
    };
  }, [asked]);

  const changeMode = (m: Mode) => {
    if (m !== "voice") {
      handsFree.current = false;
      voice.stopListening();
      voice.stopSpeaking();
    }
    setVoiceError(null);
    setMode(m);
  };

  const redo = (slot: TalkSlot) =>
    start(async () => {
      setState(await redoTalkSlot(id, slot));
    });

  return (
    <div className="space-y-6">
      <ol className="space-y-3" aria-live="polite">
        {state.turns.map((turn, i) => (
          <li key={i} className={`flex ${turn.role === "owner" ? "justify-end" : "justify-start"}`}>
            <p
              className={`max-w-[85%] whitespace-pre-line rounded-3xl px-5 py-3 text-lg leading-snug ${
                turn.role === "owner" ? "rounded-br-md bg-brand text-white" : "rounded-bl-md border border-line bg-card"
              } ${turn.role === "owner" && turn.skipped ? "opacity-60" : ""}`}
            >
              {turn.role === "owner" && turn.mode === "voice" && <span aria-hidden className="mr-1.5">🎤</span>}
              {turn.text}
            </p>
          </li>
        ))}
        {pending && outgoing && (
          <li className="flex justify-end">
            <p className="max-w-[85%] whitespace-pre-line rounded-3xl rounded-br-md bg-brand px-5 py-3 text-lg leading-snug text-white">
              {outgoing.mode === "voice" && <span aria-hidden className="mr-1.5">🎤</span>}
              {outgoing.text}
            </p>
          </li>
        )}
        {pending && (
          <li className="flex justify-start">
            <p role="status" aria-label={t.thinking} className="flex items-center gap-1.5 rounded-3xl rounded-bl-md border border-line bg-card px-5 py-4">
              {[0, 150, 300].map((d) => (
                <span key={d} className="h-2.5 w-2.5 animate-bounce rounded-full bg-app-muted/60" style={{ animationDelay: `${d}ms` }} />
              ))}
            </p>
          </li>
        )}
      </ol>

      {error && (
        <p role="alert" className="text-center font-medium text-red-700">
          {t.error}
        </p>
      )}

      {state.done ? (
        <Understood lang={lang} state={state} onRedo={redo} onContinue={() => start(() => finishTalk(id))} pending={pending} />
      ) : (
        awaiting &&
        question && (
          <Composer
            key={state.turns.length}
            lang={lang}
            mode={mode}
            canSpeak={canSpeak}
            setMode={changeMode}
            question={question}
            pending={pending}
            onSend={send}
            hours={state.profile.hours}
            voiceStatus={voice.status}
            level={voice.level}
            voiceError={voiceError}
            onMic={() => (voice.status === "listening" ? voice.stopListening() : void capture())}
            onRepeat={() => void voice.say(question.text)}
          />
        )
      )}
      <div ref={bottom} />
    </div>
  );
}

function Composer({
  lang,
  mode,
  canSpeak,
  setMode,
  question,
  pending,
  onSend,
  hours,
  voiceStatus,
  level,
  voiceError,
  onMic,
  onRepeat,
}: {
  lang: Lang;
  mode: Mode;
  canSpeak: boolean;
  setMode: (m: Mode) => void;
  question: Question;
  pending: boolean;
  onSend: (a: Omit<Answer, "slot" | "mode">) => void;
  hours?: Hours;
  voiceStatus: VoiceStatus;
  level: number;
  voiceError: VoiceError | null;
  onMic: () => void;
  onRepeat: () => void;
}) {
  const t = strings(lang).talk;
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const options = question.options ?? [];
  const single = question.kind === "choice";
  const toggle = (o: string) => setPicked((p) => (single ? [o] : p.includes(o) ? p.filter((x) => x !== o) : [...p, o]));

  return (
    <div className="sticky bottom-0 -mx-5 space-y-4 border-t border-line bg-app-bg/95 px-5 py-4 backdrop-blur">
      <div role="tablist" aria-label="Answer mode" className="flex gap-1 rounded-full bg-line/60 p-1">
        {(["voice", "chat", "tap"] as const).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            disabled={m === "voice" && !canSpeak}
            title={m === "voice" && !canSpeak ? t.voice.unsupported : undefined}
            onClick={() => setMode(m)}
            data-agent={`talk.mode.${m}`}
            className={`flex-1 rounded-full px-3 py-2 text-sm font-semibold transition disabled:opacity-40 ${mode === m ? "bg-card shadow-sm" : "text-app-muted"}`}
          >
            {m === "voice" ? "🎤 " : m === "chat" ? "⌨️ " : "👆 "}
            {t.modes[m]}
          </button>
        ))}
      </div>

      {question.kind === "hours" ? (
        <HoursPicker lang={lang} initial={hours} disabled={pending} onSave={(h) => onSend({ hours: h })} />
      ) : (
        <>
          {options.length > 0 && (
            <div className="flex flex-wrap gap-2" data-agent="talk.options">
              {options.map((o) => (
                <button
                  key={o}
                  type="button"
                  aria-pressed={picked.includes(o)}
                  onClick={() => toggle(o)}
                  className={`rounded-full border-2 px-4 py-2 text-base font-medium transition ${picked.includes(o) ? "border-brand bg-brand text-white" : "border-line bg-card hover:border-brand"}`}
                >
                  {o}
                </button>
              ))}
            </div>
          )}

          {mode === "voice" && <MicButton lang={lang} status={voiceStatus} level={level} disabled={pending} error={voiceError} onMic={onMic} onRepeat={onRepeat} />}

          {(mode === "chat" || (mode === "tap" && options.length === 0)) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (text.trim() || picked.length) {
                  onSend({ text, values: picked });
                  setText("");
                }
              }}
              className="flex gap-2"
            >
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                inputMode={question.kind === "year" ? "numeric" : "text"}
                placeholder={question.kind === "year" ? t.yearPlaceholder : t.typeHere}
                aria-label={t.typeHere}
                data-agent="talk.input"
                className="min-w-0 flex-1 rounded-full border-2 border-line bg-card px-5 py-3 text-lg outline-none focus:border-brand"
              />
              <button type="submit" disabled={pending || (!text.trim() && !picked.length)} className="rounded-full bg-brand px-6 font-semibold text-white disabled:opacity-50" data-agent="talk.send">
                {t.send}
              </button>
            </form>
          )}

          <div className="flex items-center justify-between">
            <button type="button" onClick={() => onSend({ skip: true })} disabled={pending} className="px-2 py-1 font-medium text-app-muted underline underline-offset-4" data-agent="talk.skip">
              {t.skip}
            </button>
            {options.length > 0 && (mode === "tap" || (mode === "voice" && picked.length > 0)) && (
              <button type="button" disabled={pending || !picked.length} onClick={() => onSend({ values: picked })} className="rounded-full bg-brand px-6 py-2.5 font-semibold text-white disabled:opacity-50" data-agent="talk.done">
                {t.doneChoosing}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function MicButton({
  lang,
  status,
  level,
  disabled,
  error,
  onMic,
  onRepeat,
}: {
  lang: Lang;
  status: VoiceStatus;
  level: number;
  disabled: boolean;
  error: VoiceError | null;
  onMic: () => void;
  onRepeat: () => void;
}) {
  const t = strings(lang).talk.voice;
  const listening = status === "listening";
  const busy = status === "transcribing" || disabled;
  const label = listening ? t.listening : status === "transcribing" ? t.transcribing : status === "speaking" ? t.speaking : t.tapToSpeak;
  return (
    <div className="flex flex-col items-center gap-3 py-2">
      <div className="relative grid place-items-center">
        {listening && <span aria-hidden className="absolute inset-0 rounded-full bg-brand/25 transition-transform duration-100" style={{ transform: `scale(${1.1 + level * 0.6})` }} />}
        <button
          type="button"
          onClick={onMic}
          disabled={busy}
          aria-pressed={listening}
          aria-label={label}
          data-agent="talk.mic"
          className={`relative grid h-20 w-20 place-items-center rounded-full text-white shadow-lg transition disabled:opacity-60 ${listening ? "bg-red-600" : "bg-brand hover:scale-105"}`}
        >
          {listening ? (
            <span aria-hidden className="h-6 w-6 rounded-md bg-white" />
          ) : (
            <svg aria-hidden viewBox="0 0 24 24" className="h-9 w-9" fill="currentColor">
              <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" />
            </svg>
          )}
        </button>
      </div>
      <p className={`text-center font-medium ${status === "transcribing" ? "animate-pulse" : ""}`} aria-live="polite">
        {label}
      </p>
      {error && (
        <p role="alert" className="text-center text-red-700">
          {t[ERROR_KEY[error]]}
        </p>
      )}
      <button type="button" onClick={onRepeat} disabled={listening || busy} className="text-sm font-medium text-app-muted underline underline-offset-4" data-agent="talk.repeat">
        🔊 {t.repeat}
      </button>
    </div>
  );
}

function Understood({ lang, state, onRedo, onContinue, pending }: { lang: Lang; state: TalkState; onRedo: (s: TalkSlot) => void; onContinue: () => void; pending: boolean }) {
  const t = strings(lang).talk;
  const facts = new Map(understoodFacts(state.profile).map((f) => [f.slot, f.value]));
  return (
    <section className="rounded-3xl border-2 border-brand/30 bg-card p-6" data-agent="talk.summary">
      <h2 className="text-2xl font-semibold">{t.understoodTitle}</h2>
      <p className="mt-1 text-app-muted">{t.understoodHint}</p>
      <dl className="mt-6 divide-y divide-line">
        {TALK_SLOTS.map((slot) => {
          const filled = slotFilled(state.profile, slot);
          return (
            <div key={slot} className="flex items-start gap-4 py-3">
              <div className="min-w-0 flex-1">
                <dt className="text-sm font-semibold uppercase tracking-wide text-app-muted">{t.labels[slot]}</dt>
                <dd className={`mt-1 text-lg ${filled ? "" : "text-app-muted"}`}>
                  {!filled
                    ? t.notGiven
                    : slot === "hours"
                      ? groupedHours(state.profile, lang).map((r) => (
                          <span key={r.label} className="block">
                            {r.label}: {r.value}
                          </span>
                        ))
                      : facts.get(slot)}
                </dd>
              </div>
              <button
                type="button"
                onClick={() => onRedo(slot)}
                disabled={pending}
                className={`shrink-0 rounded-full border-2 px-4 py-1.5 text-sm font-semibold ${!filled && REQUIRED_TALK.includes(slot) ? "border-brand text-brand" : "border-line"}`}
                data-agent={`talk.change.${slot}`}
              >
                {filled ? t.change : t.add}
              </button>
            </div>
          );
        })}
      </dl>
      <button type="button" onClick={onContinue} disabled={pending} className="mt-6 w-full rounded-full bg-brand px-6 py-4 text-lg font-semibold text-white disabled:opacity-60" data-agent="talk.continue">
        {t.continue}
      </button>
    </section>
  );
}
