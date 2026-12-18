"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { applyAction, askCopilot, logOutcome, type CopilotPlan, type SaveResult } from "@/app/dashboard/actions";
import { script, tabOf, type Step } from "@/lib/copilot/actions";
import { play } from "@/lib/copilot/player";
import { strings, type Lang } from "@/lib/i18n";
import { useVoice } from "@/lib/voice/useVoice";

type Phase =
  | { at: "idle" }
  | { at: "listening" }
  | { at: "thinking"; heard: string }
  | { at: "confirm"; heard: string; plan: Extract<CopilotPlan, { kind: "action" }> }
  | { at: "playing"; heard: string; step: string }
  | { at: "said"; heard?: string; text: string; tone: "ok" | "info" | "error" };

/**
 * The voice co-pilot. Owner speaks (or types) → one checked action → they confirm → it is done in front
 * of them, in the real dashboard, by the player. Answers and "can't do that yet" are just spoken back.
 */
export function Copilot({ id, lang, serverVoice, waitForSave }: { id: string; lang: Lang; serverVoice: boolean; waitForSave: (ms: number) => Promise<SaveResult | null> }) {
  const t = strings(lang).dash.copilot;
  const tabs = strings(lang).dash.tabs;
  const router = useRouter();
  const voice = useVoice(lang, serverVoice);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>({ at: "idle" });
  const [text, setText] = useState("");
  const busy = phase.at === "thinking" || phase.at === "playing";
  const stop = useRef<AbortController | null>(null);

  const say = (s: string) => void voice.say(s);

  async function ask(heard: string) {
    if (!heard.trim()) return;
    setText("");
    setPhase({ at: "thinking", heard });
    const plan = await askCopilot(id, heard).catch(() => null);
    if (!plan) return setPhase({ at: "said", heard, text: t.failed, tone: "error" });
    if (plan.kind !== "action") {
      setPhase({ at: "said", heard, text: plan.reply, tone: plan.kind === "answer" ? "info" : "error" });
      return say(plan.reply);
    }
    if (plan.actions.every((a) => a.type === "go")) return run(heard, plan);
    setPhase({ at: "confirm", heard, plan });
    if (plan.confirm) say(plan.confirm);
  }

  const stepText = (s: Step) => (s.kind === "go" ? t.steps.go(tabs[s.tab]) : t.steps[s.kind]);

  async function run(heard: string, plan: Extract<CopilotPlan, { kind: "action" }>) {
    voice.stopSpeaking();
    setPhase({ at: "playing", heard, step: t.doing });
    stop.current = new AbortController();
    let ok = true;
    // One change at a time, each through the page and its own Save; the next starts once the page has refreshed.
    for (const action of plan.actions) {
      const saved = action.type === "go" ? Promise.resolve(null) : waitForSave(action.type === "toggle_section" ? 4000 : 12000);
      try {
        await play(script(action), { signal: stop.current.signal, onStep: (s) => setPhase({ at: "playing", heard, step: stepText(s) }) });
        const r = await saved;
        if (r && !r.ok) ok = false;
      } catch {
        // Couldn't drive the page: make the same change directly so the owner still gets what they asked for.
        if (action.type !== "go") ok = (await applyAction(id, action).catch(() => ({ ok: false }) as SaveResult)).ok && ok;
        router.refresh();
      }
      if (!ok) break;
      await new Promise((r) => setTimeout(r, 900));
    }
    if (plan.logId) void logOutcome(plan.logId, ok ? "done" : "failed");
    if (plan.actions.every((a) => a.type === "go")) return setPhase({ at: "idle" });
    const msg = ok ? t.done : t.failed;
    setPhase({ at: "said", heard, text: msg, tone: ok ? "ok" : "error" });
    say(msg);
  }

  async function listen() {
    if (phase.at === "listening") return voice.stopListening();
    voice.stopSpeaking();
    setPhase({ at: "listening" });
    const r = await voice.listen();
    if ("text" in r) void ask(r.text);
    else {
      const v = strings(lang).talk.voice;
      const msg = { "not-heard": v.notHeard, "mic-blocked": v.micBlocked, unsupported: v.unsupported, failed: v.failed }[r.error];
      setPhase({ at: "said", text: msg, tone: "error" });
    }
  }

  // The "Try saying" examples on the home tab send their text here.
  const askRef = useRef<(s: string) => void>(() => {});
  useEffect(() => {
    askRef.current = (s: string) => {
      setOpen(true);
      void ask(s);
    };
  });
  useEffect(() => {
    const onAsk = (e: Event) => askRef.current((e as CustomEvent<string>).detail);
    window.addEventListener("copilot:ask", onAsk);
    return () => window.removeEventListener("copilot:ask", onAsk);
  }, []);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-agent="copilot.open"
        className="fixed bottom-5 right-5 z-30 flex max-w-[calc(100vw-2.5rem)] items-center gap-3 whitespace-nowrap rounded-full bg-brand py-3 pl-3 pr-6 text-lg font-semibold text-white shadow-xl transition hover:brightness-110"
      >
        <span className="grid h-11 w-11 place-items-center rounded-full bg-white/20" aria-hidden>
          🎤
        </span>
        <span className="sm:hidden">{t.openShort}</span>
        <span className="hidden sm:inline">{t.open}</span>
      </button>
    );
  }

  // While it works, shrink to a pill so the owner can watch the page change.
  if (phase.at === "playing") {
    return (
      <div role="status" aria-live="polite" className="fixed bottom-5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full bg-app-ink px-6 py-3 text-lg font-medium text-white shadow-2xl">
        <span className="h-3 w-3 animate-pulse rounded-full bg-brand" aria-hidden />
        {phase.step}
        <button type="button" onClick={() => stop.current?.abort()} className="ml-2 rounded-full bg-white/15 px-3 py-1 text-sm">
          ■
        </button>
      </div>
    );
  }

  return (
    <section aria-label={t.title} className="fixed inset-x-3 bottom-3 z-30 rounded-3xl border-2 border-line bg-card p-5 shadow-2xl sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[26rem]">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{t.title}</h2>
        <button
          type="button"
          onClick={() => {
            voice.stopSpeaking();
            voice.stopListening();
            setOpen(false);
            setPhase({ at: "idle" });
          }}
          className="rounded-full px-3 py-1 text-app-muted hover:bg-line/50"
          aria-label={t.close}
        >
          ✕
        </button>
      </div>

      {"heard" in phase && phase.heard && <p className="mt-3 rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-right text-white">{phase.heard}</p>}

      {phase.at === "thinking" && (
        <p className="mt-3 flex items-center gap-2 text-app-muted" role="status">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" aria-hidden />
          {t.thinking}
        </p>
      )}

      {phase.at === "confirm" && (
        <div className="mt-3 space-y-3">
          <p className="whitespace-pre-line rounded-2xl rounded-bl-md border border-line bg-app-bg px-4 py-3 text-lg">{phase.plan.confirm}</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => run(phase.heard, phase.plan)} data-agent="copilot.yes" className="flex-1 rounded-full bg-brand px-5 py-3 text-lg font-semibold text-white">
              {t.confirmYes}
            </button>
            <button
              type="button"
              onClick={() => {
                if (phase.plan.logId) void logOutcome(phase.plan.logId, "cancelled");
                setPhase({ at: "said", text: t.cancelled, tone: "info" });
              }}
              data-agent="copilot.no"
              className="rounded-full border-2 border-line px-6 py-3 text-lg font-semibold"
            >
              {t.confirmNo}
            </button>
          </div>
          <p className="text-sm text-app-muted">→ {[...new Set(phase.plan.actions.map((a) => tabs[tabOf(a)]))].join(", ")}</p>
        </div>
      )}

      {phase.at === "said" && (
        <p className={`mt-3 rounded-2xl rounded-bl-md px-4 py-3 text-lg ${phase.tone === "ok" ? "bg-green-50 text-green-900" : phase.tone === "error" ? "bg-red-50 text-red-900" : "border border-line bg-app-bg"}`} role="status">
          {phase.tone === "ok" && "✓ "}
          {phase.text}
        </p>
      )}

      {phase.at !== "confirm" && (
        <div className="mt-4 space-y-3">
          <button
            type="button"
            onClick={listen}
            disabled={busy}
            data-agent="copilot.mic"
            className={`flex w-full items-center justify-center gap-3 rounded-full px-6 py-4 text-lg font-semibold text-white transition disabled:opacity-60 ${phase.at === "listening" ? "bg-red-600" : "bg-brand hover:brightness-110"}`}
          >
            <span aria-hidden className={phase.at === "listening" ? "animate-pulse" : ""}>🎤</span>
            {phase.at === "listening" ? t.listening : phase.at === "said" ? t.again : t.open}
          </button>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void ask(text);
            }}
          >
            <input value={text} onChange={(e) => setText(e.target.value)} disabled={busy} placeholder={t.placeholder} aria-label={t.placeholder} data-agent="copilot.input" className="min-w-0 flex-1 rounded-full border-2 border-line bg-app-bg px-4 py-2.5 outline-none focus:border-brand" />
            <button type="submit" disabled={busy || !text.trim()} className="rounded-full border-2 border-brand px-4 font-semibold text-brand disabled:opacity-40" data-agent="copilot.send">
              {t.send}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
