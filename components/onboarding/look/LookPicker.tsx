"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { saveLook } from "@/app/start/look-actions";
import { resizeImage } from "@/lib/client/resizeImage";
import { usePastedImages } from "@/lib/client/usePastedImages";
import { strings, type Lang } from "@/lib/i18n";
import { applyRemovals, buildBrief, describeBrief, type TraitKey, type Traits } from "@/lib/style/brief";
import type { LibraryItem } from "@/lib/style/library";
import { useVoice } from "@/lib/voice/useVoice";

type Door = "options" | "examples" | "describe";
type Example = { label: string; traits: Traits };
type StyleResponse = { ok: true; traits: Traits; title?: string } | { ok: false; reason: string };

export function LookPicker({ id, lang, library, siteLanguage, serverVoice }: { id: string; lang: Lang; library: LibraryItem[]; siteLanguage: Lang; serverVoice: boolean }) {
  const t = strings(lang).look;
  const [door, setDoor] = useState<Door>(library.length ? "options" : "describe");
  const [liked, setLiked] = useState<string[]>([]);
  const [examples, setExamples] = useState<Example[]>([]);
  const [description, setDescription] = useState("");
  const [descriptionTraits, setDescriptionTraits] = useState<Traits | undefined>();
  const [removed, setRemoved] = useState<TraitKey[]>([]);
  const [siteLang, setSiteLang] = useState<Lang>(siteLanguage);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSave] = useTransition();

  const brief = useMemo(() => {
    const traits = [...liked.map((l) => library.find((i) => i.id === l)?.traits).filter((x): x is Traits => !!x), ...examples.map((e) => e.traits), ...(descriptionTraits ? [descriptionTraits, descriptionTraits] : [])];
    return traits.length ? applyRemovals(buildBrief(traits), removed) : null;
  }, [liked, examples, descriptionTraits, removed, library]);
  const chips = brief ? describeBrief(brief, lang) : [];

  async function analyse(fill: (f: FormData) => Promise<void> | void): Promise<StyleResponse | null> {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      await fill(form);
      const res = await fetch("/api/extract/style", { method: "POST", body: form });
      return (await res.json()) as StyleResponse;
    } catch {
      setError(t.failed);
      return null;
    } finally {
      setBusy(false);
    }
  }

  const toggleLike = (itemId: string) => setLiked((cur) => (cur.includes(itemId) ? cur.filter((x) => x !== itemId) : [...cur, itemId]));

  const make = () =>
    startSave(async () => {
      const r = await saveLook(id, { liked, examples: examples.map((e) => e.traits), description: description.trim() || undefined, descriptionTraits, removed, siteLanguage: siteLang });
      if (r?.error) setError(t.failed);
    });

  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-3" role="tablist">
        {(["options", "examples", "describe"] as const).map((d) => (
          <button
            key={d}
            role="tab"
            aria-selected={door === d}
            onClick={() => setDoor(d)}
            data-agent={`look.door.${d}`}
            className={`rounded-2xl border-2 p-4 text-left transition ${door === d ? "border-brand bg-brand/5" : "border-line bg-card hover:border-brand/60"}`}
          >
            <span className="text-2xl" aria-hidden>
              {d === "options" ? "🖼️" : d === "examples" ? "📌" : "💬"}
            </span>
            <span className="mt-2 block text-lg font-semibold">{t[d]}</span>
            <span className="mt-0.5 block text-sm text-app-muted">{t[`${d}Hint`]}</span>
          </button>
        ))}
      </div>

      {door === "options" &&
        (library.length ? (
          <section>
            <p className="mb-3 font-medium text-app-muted">{t.likedCount(liked.length)}</p>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" data-agent="look.library">
              {library.map((item) => {
                const on = liked.includes(item.id);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => toggleLike(item.id)}
                      aria-pressed={on}
                      aria-label={`${t.like}: ${item.traits.vibeWords.join(", ")}`}
                      className={`group relative block w-full overflow-hidden rounded-2xl border-4 text-left transition ${on ? "border-brand" : "border-transparent hover:border-brand/40"}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- local screenshots, fixed size */}
                      <img src={item.image} alt="" loading="lazy" className="aspect-[4/5] w-full object-cover object-top" />
                      <span className={`absolute right-2 top-2 grid h-10 w-10 place-items-center rounded-full text-xl shadow ${on ? "bg-brand text-white" : "bg-white/90 text-app-muted"}`}>{on ? "♥" : "♡"}</span>
                      <span className="absolute inset-x-0 bottom-0 flex gap-1 bg-gradient-to-t from-black/70 to-transparent p-2 pt-6">
                        {item.traits.palette.slice(0, 5).map((c) => (
                          <span key={c} className="h-4 w-4 rounded-full border border-white/70" style={{ background: c }} />
                        ))}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : (
          <p className="rounded-2xl bg-card p-5 text-app-muted">{t.libraryEmpty}</p>
        ))}

      {door === "examples" && (
        <ExamplesPanel
          lang={lang}
          busy={busy}
          examples={examples}
          onRemove={(i) => setExamples((cur) => cur.filter((_, j) => j !== i))}
          onLink={async (url) => {
            const r = await analyse((f) => {
              f.set("kind", "link");
              f.set("url", url);
            });
            if (r?.ok) setExamples((cur) => [...cur, { label: r.title?.slice(0, 40) || new URL(/^https?:/.test(url) ? url : `https://${url}`).hostname, traits: r.traits }]);
            else if (r) setError(t.exampleFailed);
            return !!r?.ok;
          }}
          onShot={async (file) => {
            const r = await analyse(async (f) => {
              f.set("kind", "photo");
              f.set("image", await resizeImage(file, 1400), "shot.jpg");
            });
            if (r?.ok) setExamples((cur) => [...cur, { label: file.name.slice(0, 30), traits: r.traits }]);
            else if (r) setError(t.failed);
          }}
        />
      )}

      {door === "describe" && (
        <DescribePanel
          lang={lang}
          busy={busy}
          serverVoice={serverVoice}
          value={description}
          onChange={setDescription}
          onUse={async () => {
            const r = await analyse((f) => {
              f.set("kind", "text");
              f.set("text", description);
            });
            if (r?.ok) setDescriptionTraits(r.traits);
            else if (r) setError(t.failed);
          }}
        />
      )}

      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 font-medium text-red-800">
          {error}
        </p>
      )}

      <section className="rounded-3xl border-2 border-brand/30 bg-card p-6" data-agent="look.summary">
        <h2 className="text-2xl font-semibold">{t.summaryTitle}</h2>
        <p className="mt-1 text-app-muted">{chips.length ? t.summaryHint : t.summaryEmpty}</p>
        {chips.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2">
            {chips.map((c) => (
              <li key={c.key} className="flex items-center gap-2 rounded-full border-2 border-line bg-app-bg py-1.5 pl-4 pr-1.5">
                {c.colours && (
                  <span className="flex -space-x-1">
                    {c.colours.map((col) => (
                      <span key={col} className="h-5 w-5 rounded-full border-2 border-white" style={{ background: col }} />
                    ))}
                  </span>
                )}
                <span className="font-medium">{c.label}</span>
                <button type="button" onClick={() => setRemoved((cur) => [...cur, c.key])} aria-label={`Remove ${c.label}`} className="grid h-7 w-7 place-items-center rounded-full text-app-muted hover:bg-red-50 hover:text-red-700">
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <fieldset className="mt-6">
          <legend className="font-semibold">{t.siteLanguage}</legend>
          <div className="mt-2 flex gap-2">
            {(["en", "hi"] as const).map((l) => (
              <label key={l} className={`cursor-pointer rounded-full border-2 px-5 py-2 font-medium ${siteLang === l ? "border-brand bg-brand text-white" : "border-line"}`}>
                <input type="radio" name="siteLanguage" value={l} checked={siteLang === l} onChange={() => setSiteLang(l)} className="sr-only" />
                {l === "en" ? "English" : "हिंदी"}
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <div className="sticky bottom-0 -mx-5 border-t border-line bg-app-bg/95 px-5 py-4 backdrop-blur">
        <button type="button" onClick={make} disabled={saving || busy} className="w-full rounded-full bg-brand px-6 py-4 text-lg font-semibold text-white disabled:opacity-60" data-agent="look.make">
          {saving ? t.making : chips.length ? `✨ ${t.make}` : `✨ ${t.surprise}`}
        </button>
      </div>
    </div>
  );
}

function Busy({ text }: { text: string }) {
  return (
    <p className="flex items-center gap-3 text-app-muted" role="status">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand border-t-transparent" aria-hidden />
      {text}
    </p>
  );
}

function ExamplesPanel({ lang, busy, examples, onLink, onShot, onRemove }: { lang: Lang; busy: boolean; examples: Example[]; onLink: (url: string) => Promise<boolean>; onShot: (f: File) => void; onRemove: (i: number) => void }) {
  const t = strings(lang).look;
  const [url, setUrl] = useState("");
  const input = useRef<HTMLInputElement>(null);
  usePastedImages((files) => onShot(files[0]), !busy);
  return (
    <div className="space-y-4 rounded-2xl bg-card p-5">
      {busy ? (
        <Busy text={t.analysing} />
      ) : (
        <>
          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (url.trim() && (await onLink(url.trim()))) setUrl("");
            }}
          >
            <input value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" placeholder={t.linkPlaceholder} aria-label={t.linkPlaceholder} className="min-w-0 flex-1 rounded-full border-2 border-line px-5 py-3 text-lg outline-none focus:border-brand" data-agent="look.link.input" />
            <button type="submit" disabled={!url.trim()} className="rounded-full bg-brand px-6 font-semibold text-white disabled:opacity-50" data-agent="look.link.add">
              {t.add}
            </button>
          </form>
          <input
            ref={input}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) onShot(f);
            }}
          />
          <button type="button" onClick={() => input.current?.click()} className="w-full rounded-2xl border-2 border-dashed border-brand/50 px-5 py-5 font-semibold text-brand hover:bg-brand/5" data-agent="look.shot">
            📷 {t.uploadShot}
            <span className="mt-1 block text-sm font-normal text-app-muted">{strings(lang).menu.pasteHint}</span>
          </button>
        </>
      )}
      {examples.length > 0 && (
        <ul className="space-y-2">
          {examples.map((ex, i) => (
            <li key={i} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2">
              <span className="flex -space-x-1">
                {ex.traits.palette.slice(0, 4).map((c) => (
                  <span key={c} className="h-5 w-5 rounded-full border-2 border-white" style={{ background: c }} />
                ))}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">{ex.label}</span>
              <span className="text-sm text-green-700">✓ {t.exampleAdded}</span>
              <button type="button" onClick={() => onRemove(i)} aria-label="Remove" className="grid h-8 w-8 place-items-center rounded-full text-app-muted hover:bg-red-50">
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DescribePanel({ lang, busy, serverVoice, value, onChange, onUse }: { lang: Lang; busy: boolean; serverVoice: boolean; value: string; onChange: (v: string) => void; onUse: () => void }) {
  const t = strings(lang).look;
  const tv = strings(lang).talk.voice;
  const voice = useVoice(lang, serverVoice);
  const listening = voice.status === "listening";
  return (
    <div className="space-y-3 rounded-2xl bg-card p-5">
      {busy ? (
        <Busy text={t.analysing} />
      ) : (
        <>
          <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={3} placeholder={t.describePlaceholder} aria-label={t.describe} className="w-full rounded-2xl border-2 border-line px-4 py-3 text-lg outline-none focus:border-brand" data-agent="look.describe.input" />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={async () => {
                if (listening) return voice.stopListening();
                const r = await voice.listen();
                if ("text" in r) onChange(value.trim() ? `${value.trim()} ${r.text}` : r.text);
              }}
              disabled={voice.status === "transcribing"}
              className={`flex items-center gap-2 rounded-full px-5 py-3 font-semibold text-white ${listening ? "bg-red-600" : "bg-app-ink"}`}
            >
              🎤 {listening ? tv.listening : voice.status === "transcribing" ? tv.transcribing : tv.tapToSpeak}
            </button>
            <button type="button" onClick={onUse} disabled={!value.trim()} className="ml-auto rounded-full bg-brand px-6 py-3 font-semibold text-white disabled:opacity-50" data-agent="look.describe.use">
              {t.useThis}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
