"use client";

import { useRef, useState, useTransition } from "react";
import { saveMenu } from "@/app/start/menu-actions";
import { resizeImage } from "@/lib/client/resizeImage";
import { imagesFrom, usePastedImages } from "@/lib/client/usePastedImages";
import { strings, type Lang } from "@/lib/i18n";
import { ItemRow } from "@/components/menu/ItemRow";
import { moved } from "@/lib/list";
import { mergeItems, type MenuItem } from "@/lib/menu/items";
import { useVoice } from "@/lib/voice/useVoice";

type Source = "photo" | "link" | "say";
type ExtractResponse = { ok: true; items: MenuItem[] } | { ok: false; reason: "no-items" | "ai-unavailable" | "link-unreadable" | "invalid-url" };

const ICON: Record<Source, string> = { photo: "📷", link: "🔗", say: "🎤" };

export function MenuBuilder({ id, lang, category, initial, serverVoice }: { id: string; lang: Lang; category?: string; initial: MenuItem[]; serverVoice: boolean }) {
  const t = strings(lang).menu;
  const [items, setItems] = useState<MenuItem[]>(initial);
  const [open, setOpen] = useState<Source | null>(initial.length ? null : "photo");
  const [busy, setBusy] = useState<Source | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [saving, startSave] = useTransition();
  const listRef = useRef<HTMLDivElement>(null);

  const readPhotos = (files: File[]) => {
    setOpen("photo");
    void extract("photo", async (f) => {
      for (const file of files.slice(0, 5)) f.append("images", await resizeImage(file), "menu.jpg");
    });
  };
  // A copied screenshot of a menu or an IndiaMART page can be pasted straight in, from any panel.
  usePastedImages(readPhotos, !busy);

  async function extract(kind: "photo" | "text" | "link", fill: (f: FormData) => Promise<void> | void) {
    const source: Source = kind === "text" ? "say" : kind;
    setBusy(source);
    setMessage(null);
    try {
      const form = new FormData();
      form.set("kind", kind);
      if (category) form.set("category", category);
      await fill(form);
      const res = await fetch("/api/extract/menu", { method: "POST", body: form });
      const data = (await res.json()) as ExtractResponse;
      if (!res.ok || !("ok" in data)) throw new Error("failed");
      if (data.ok) {
        setItems((cur) => mergeItems(cur, data.items));
        setMessage({ tone: "ok", text: t.found(data.items.length) });
        setTimeout(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
        return true;
      }
      const text = { "no-items": t.noItems, "link-unreadable": t.linkUnreadable, "invalid-url": t.invalidUrl, "ai-unavailable": t.aiUnavailable }[data.reason];
      setMessage({ tone: "error", text });
      if (data.reason === "link-unreadable") setOpen("photo");
      if (data.reason === "ai-unavailable") setOpen("say");
    } catch {
      setMessage({ tone: "error", text: t.failed });
    } finally {
      setBusy(null);
    }
    return false;
  }

  const update = (i: number, patch: Partial<MenuItem>) => setItems((cur) => cur.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const remove = (i: number) => setItems((cur) => cur.filter((_, j) => j !== i));
  const save = () =>
    startSave(async () => {
      const r = await saveMenu(
        id,
        items.map((i) => ({ ...i, name: i.name.trim(), price: i.price?.trim() || undefined, note: i.note?.trim() || undefined })),
      );
      if (r?.error) setMessage({ tone: "error", text: t.failed });
    });

  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-3" role="tablist">
        {(["photo", "link", "say"] as const).map((s) => (
          <button
            key={s}
            role="tab"
            aria-selected={open === s}
            onClick={() => setOpen(open === s ? null : s)}
            data-agent={`menu.source.${s}`}
            className={`card p-4 text-left transition ${open === s ? "!border-brand bg-brand-soft" : "hover:border-line-strong"}`}
          >
            <span className="text-2xl" aria-hidden>
              {ICON[s]}
            </span>
            <span className="mt-2 block font-semibold">{t[s]}</span>
            <span className="mt-0.5 block text-sm text-app-muted">{t[`${s}Hint`]}</span>
          </button>
        ))}
      </div>

      {open === "photo" && <PhotoPanel lang={lang} busy={busy === "photo"} onPhotos={readPhotos} />}
      {open === "link" && <LinkPanel lang={lang} busy={busy === "link"} onLink={(url) => extract("link", (f) => f.set("url", url))} />}
      {open === "say" && <SayPanel lang={lang} busy={busy === "say"} serverVoice={serverVoice} onText={(text) => extract("text", (f) => f.set("text", text))} />}

      {message && (
        <p role={message.tone === "error" ? "alert" : "status"} className={`rounded-lg border px-4 py-3 text-sm font-medium ${message.tone === "error" ? "border-[#f8c9d0] bg-[#fff1f3] text-[#a3132c]" : "border-[#bfe8cf] bg-[#effaf3] text-[#0c6b35]"}`}>
          {message.text}
        </p>
      )}

      <section ref={listRef} className="scroll-mt-28" data-agent="menu.list">
        <h2 className="text-2xl font-semibold">{t.listTitle}</h2>
        <p className="mt-1 text-app-muted">{items.length ? t.listHint : t.empty}</p>
        <ul className="mt-4 space-y-3">
          {items.map((it, i) => (
            <ItemRow
              key={i}
              item={it}
              lang={lang}
              businessId={id}
              onChange={(patch) => update(i, patch)}
              onRemove={() => remove(i)}
              onMove={(by) => setItems((cur) => moved(cur, i, by))}
              first={i === 0}
              last={i === items.length - 1}
            />
          ))}
        </ul>
        <button type="button" onClick={() => setItems((cur) => [...cur, { name: "" }])} className="btn btn-secondary mt-3 border-dashed" data-agent="menu.add">
          + {t.addItem}
        </button>
      </section>

      <div className="sticky bottom-0 -mx-5 border-t border-line bg-app-bg/90 px-5 py-4 backdrop-blur-md sm:-mx-6 sm:px-6">
        <button type="button" onClick={save} disabled={saving || !!busy} className="btn btn-primary btn-lg btn-block" data-agent="menu.continue">
          {saving ? t.saving : items.some((i) => i.name.trim()) ? t.continue : t.skip}
        </button>
      </div>
    </div>
  );
}

function Busy({ text }: { text: string }) {
  return (
    <p className="flex items-center gap-3 text-app-muted" role="status">
      <span className="h-5 w-5 animate-spin rounded-full border border-brand border-t-transparent" aria-hidden />
      {text}
    </p>
  );
}

function PhotoPanel({ lang, busy, onPhotos }: { lang: Lang; busy: boolean; onPhotos: (files: File[]) => void }) {
  const t = strings(lang).menu;
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      className={`card card-pad transition ${over ? "ring-4 ring-brand/40" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const files = imagesFrom(e.dataTransfer);
        if (files.length && !busy) onPhotos(files);
      }}
    >
      {busy ? (
        <Busy text={t.readingPhoto} />
      ) : (
        <>
          <input
            ref={input}
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            data-agent="menu.photo.input"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              if (files.length) onPhotos(files);
            }}
          />
          <button type="button" onClick={() => input.current?.click()} className="w-full rounded-lg border border-dashed border-line-strong bg-[#fafafb] px-5 py-8 font-medium text-brand transition hover:border-brand hover:bg-brand-soft" data-agent="menu.photo.pick">
            📷 {t.choosePhotos}
            <span className="mt-1 block text-sm font-normal text-app-muted">{over ? t.dropHint : t.upTo}</span>
          </button>
          <p className="mt-3 text-center text-sm text-app-muted">{t.pasteHint}</p>
        </>
      )}
    </div>
  );
}

function LinkPanel({ lang, busy, onLink }: { lang: Lang; busy: boolean; onLink: (url: string) => void }) {
  const t = strings(lang).menu;
  const [url, setUrl] = useState("");
  return (
    <form
      className="card card-pad flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (url.trim()) onLink(url.trim());
      }}
    >
      {busy ? (
        <Busy text={t.reading} />
      ) : (
        <>
          <input value={url} onChange={(e) => setUrl(e.target.value)} type="url" inputMode="url" placeholder={t.linkPlaceholder} aria-label={t.link} className="input min-w-0 flex-1" data-agent="menu.link.input" />
          <button type="submit" disabled={!url.trim()} className="btn btn-primary !h-11" data-agent="menu.link.read">
            {t.read}
          </button>
        </>
      )}
    </form>
  );
}

function SayPanel({ lang, busy, serverVoice, onText }: { lang: Lang; busy: boolean; serverVoice: boolean; onText: (text: string) => Promise<boolean> }) {
  const t = strings(lang).menu;
  const tv = strings(lang).talk.voice;
  const [text, setText] = useState("");
  const voice = useVoice(lang, serverVoice);
  const listening = voice.status === "listening";

  const mic = async () => {
    if (listening) return voice.stopListening();
    const r = await voice.listen();
    if ("text" in r) setText((cur) => (cur.trim() ? `${cur.trim()}, ${r.text}` : r.text));
  };

  return (
    <form
      className="card card-pad space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (text.trim() && (await onText(text.trim()))) setText("");
      }}
    >
      {busy ? (
        <Busy text={t.reading} />
      ) : (
        <>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder={t.sayPlaceholder} aria-label={t.say} className="input" data-agent="menu.say.input" />
          <div className="flex items-center gap-3">
            <button type="button" onClick={mic} disabled={voice.status === "transcribing"} className={`btn ${listening ? "bg-[#e5484d] text-white" : "btn-secondary"}`} data-agent="menu.say.mic">
              🎤 {listening ? tv.listening : voice.status === "transcribing" ? tv.transcribing : tv.tapToSpeak}
            </button>
            <button type="submit" disabled={!text.trim()} className="btn btn-primary ml-auto" data-agent="menu.say.read">
              {t.read}
            </button>
          </div>
        </>
      )}
    </form>
  );
}
