"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { improveSite, liveSite, publishEdits } from "@/app/dashboard/edit-actions";
import { setItemPhoto, setShopPhoto } from "@/app/photo-actions";
import { PhotoEditContext, type PhotoTarget } from "@/components/sections/PhotoSlot";
import { SiteRenderer, SiteTheme } from "@/components/SiteRenderer";
import { strings, type Lang } from "@/lib/i18n";
import type { BusinessProfile } from "@/lib/profile/schema";
import { FONT_LABELS } from "@/lib/site/fonts";
import { LAYOUTS, type Layout, type Section, type SiteDoc, type Theme } from "@/lib/site/schema";

type Props = { id: string; lang: Lang; profile: BusinessProfile; site: SiteDoc; themes: Theme[]; siteUrl: string };
type Note = { kind: "ai" | "error" | "ok"; text: string; extra?: string } | null;
type Sample = { quote: string; author: string };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const fixed = (s: Section) => s.type === "hero" || s.type === "footer"; // hero stays first, footer last

/**
 * Edit a published website: layouts, order, show/hide, colours, photos, and "tell the AI what you don't like".
 * Everything happens on a working copy with undo; nothing goes live until "Publish changes".
 */
export function Editor({ id, lang, profile, site, themes, siteUrl }: Props) {
  const t = strings(lang);
  const e = t.edit;
  const router = useRouter();
  const [live, setLive] = useState(site);
  const [doc, setDoc] = useState(site);
  const [history, setHistory] = useState<SiteDoc[]>([]);
  const [wish, setWish] = useState("");
  const [scope, setScope] = useState<string | null>(null);
  const [note, setNote] = useState<Note>(null);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [thinking, startThinking] = useTransition();
  const [publishing, startPublishing] = useTransition();
  const askRef = useRef<HTMLTextAreaElement>(null);
  const dirty = !same(doc, live);

  useEffect(() => {
    if (!dirty) return;
    const warn = (ev: BeforeUnloadEvent) => ev.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const change = (next: SiteDoc) => {
    if (same(next, doc)) return;
    setHistory((h) => [...h.slice(-29), doc]);
    setDoc(next);
  };
  const undo = () => {
    const prev = history.at(-1);
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setDoc(prev);
    setNote(null);
  };
  const setSection = (sid: string, patch: Partial<Pick<Section, "layout" | "hidden">>) =>
    change({ ...doc, sections: doc.sections.map((s) => (s.id === sid ? ({ ...s, ...patch } as Section) : s)) });
  const move = (i: number, by: -1 | 1) => {
    const j = i + by;
    const list = [...doc.sections];
    if (fixed(list[i]) || !list[j] || fixed(list[j])) return;
    [list[i], list[j]] = [list[j], list[i]];
    change({ ...doc, sections: list });
  };

  const partName = (s: Section) => t.choose.parts[s.type];
  const scoped = doc.sections.find((s) => s.id === scope);

  const ask = (text = wish) => {
    if (!text.trim() || thinking) return;
    setNote(null);
    startThinking(async () => {
      const res = await improveSite(id, doc, text, scope);
      if ("error" in res) {
        setNote({ kind: "error", text: res.error === "no-ai" ? e.aiNoAi : e.aiNothing });
        return;
      }
      const showSamples = res.sampleReviews.length > 0 && !profile.testimonials.length; // real reviews always win
      if (showSamples) setSamples(res.sampleReviews);
      const names = res.changed.map((c) => (c === "theme" ? e.theme : (res.doc.sections.find((s) => s.id === c) ?? null))).map((x) => (typeof x === "string" ? x : x ? partName(x) : ""));
      if (res.changed.length) change(res.doc);
      else if (!showSamples) {
        setNote({ kind: "error", text: res.reply || e.aiNothing });
        return;
      }
      setNote({ kind: "ai", text: res.reply, extra: [names.filter(Boolean).length ? e.aiChanged(names.filter(Boolean).join(", ")) : "", res.rejected.length ? e.aiSkipped : ""].filter(Boolean).join(" ") });
      setWish("");
    });
  };

  const publish = () =>
    startPublishing(async () => {
      const res = await publishEdits(id, doc);
      if ("error" in res) return setNote({ kind: "error", text: e.aiNothing });
      const fresh = await liveSite(id);
      setLive(fresh);
      setDoc(fresh);
      setHistory([]);
      setNote({ kind: "ok", text: e.published });
    });

  const restart = () => {
    change(live);
    setNote(null);
  };

  const photoEdit = {
    businessId: id,
    lang,
    onPhoto: async (target: PhotoTarget, url: string | null) => {
      await ("shop" in target ? setShopPhoto(id, target.shop, url) : setItemPhoto(id, target.item, url));
      router.refresh();
    },
  };

  // Sample reviews appear only here, and only when the owner has no real ones.
  const previewProfile = useMemo(() => (samples.length ? { ...profile, testimonials: samples } : profile), [samples, profile]);
  const uniqueThemes = themes.filter((th, i) => themes.findIndex((x) => same(x, th)) === i);

  return (
    <div className="min-h-screen bg-app-bg">
      <header className="sticky top-0 z-30 border-b border-line bg-app-bg/85 backdrop-blur-md">
        <div className="mx-auto flex min-h-14 max-w-[1500px] flex-wrap items-center gap-3 px-4 py-2">
          <Link
            href={`/dashboard/${id}`}
            onClick={(ev) => {
              if (dirty && !confirm(e.leave)) ev.preventDefault();
            }}
            className="btn btn-ghost btn-sm -ml-2"
            data-agent="edit.back"
          >
            ← {e.back}
          </Link>
          <h1 className="font-semibold">{e.title}</h1>
          <span className={`${dirty ? "badge badge-amber" : "text-sm text-app-muted"}`}>{dirty ? `● ${e.unsaved}` : e.noChanges}</span>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={undo} disabled={!history.length} className="btn btn-secondary btn-sm" data-agent="edit.undo">
              ↶ {e.undo}
            </button>
            <button type="button" onClick={restart} disabled={!dirty} className="btn btn-ghost btn-sm hidden sm:inline-flex" data-agent="edit.restart">
              {e.restart}
            </button>
            <a href={siteUrl} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm hidden md:inline-flex">
              {t.dash.viewSite} ↗
            </a>
            <button type="button" onClick={publish} disabled={!dirty || publishing} className="btn btn-primary btn-sm" data-agent="edit.publish">
              {publishing ? e.publishing : e.publish}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1500px] gap-5 px-4 py-5 lg:grid-cols-[380px_1fr]">
        <aside className="space-y-5 lg:sticky lg:top-[72px] lg:max-h-[calc(100vh-88px)] lg:overflow-y-auto lg:pr-1">
          {/* AI change box */}
          <section className="card p-4">
            <h2 className="font-semibold">✨ {e.aiTitle}</h2>
            <p className="mt-1 text-sm text-app-muted">{e.aiHint}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => setScope(null)} className={`chip !min-h-7 !px-2.5 !text-sm ${scope ? "" : "is-on"}`} data-agent="edit.ai.scope.all">
                {e.aiScopeAll}
              </button>
              {scoped && (
                <button type="button" onClick={() => setScope(null)} className="chip is-on !min-h-7 !px-2.5 !text-sm" data-agent="edit.ai.scope.clear">
                  {e.aiScopeOne(partName(scoped))} ×
                </button>
              )}
            </div>
            <textarea
              ref={askRef}
              value={wish}
              onChange={(ev) => setWish(ev.target.value)}
              onKeyDown={(ev) => {
                if (ev.key === "Enter" && !ev.shiftKey) {
                  ev.preventDefault();
                  ask();
                }
              }}
              rows={3}
              maxLength={600}
              placeholder={e.aiPlaceholder}
              className="input mt-3 resize-none"
              data-agent="edit.ai.input"
            />
            <button type="button" onClick={() => ask()} disabled={!wish.trim() || thinking} className="btn btn-primary btn-block mt-2" data-agent="edit.ai.go">
              {thinking ? e.aiThinking : `✨ ${e.aiGo}`}
            </button>
            {!scope && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {e.aiExamples.map((x) => (
                  <button key={x} type="button" disabled={thinking} onClick={() => ask(x)} className="chip !min-h-7 !px-2.5 !text-sm">
                    {x}
                  </button>
                ))}
              </div>
            )}
            {note && (
              <div role="status" className={`mt-3 rounded-lg border px-4 py-3 text-sm ${note.kind === "error" ? "border-[#f8c9d0] bg-[#fff1f3] text-[#a3132c]" : "border-[#bfe8cf] bg-[#effaf3] text-[#0c6b35]"}`} data-agent="edit.ai.note">
                <p className="font-medium">{note.text}</p>
                {note.extra && <p className="mt-1 opacity-80">{note.extra}</p>}
                {note.kind === "ai" && history.length > 0 && (
                  <button type="button" onClick={undo} className="mt-2 font-semibold underline underline-offset-4">
                    ↶ {e.undo}
                  </button>
                )}
              </div>
            )}
          </section>

          {samples.length > 0 && (
            <div className="rounded-lg border border-[#f6e0a8] bg-[#fffaeb] px-4 py-3 text-sm text-[#7a4a00]" data-agent="edit.samples">
              <p>{e.samplesNote}</p>
              <button type="button" onClick={() => setSamples([])} className="mt-1 font-semibold underline underline-offset-4">
                {e.samplesClear}
              </button>
            </div>
          )}

          {/* Sections */}
          <section className="card p-4">
            <h2 className="font-semibold">{e.sectionsTitle}</h2>
            <ol className="mt-3 space-y-2">
              {doc.sections.map((s, i) => (
                <li key={s.id} className={`rounded-lg border px-3 py-2.5 transition ${scope === s.id ? "border-brand bg-brand-soft" : "border-line hover:border-line-strong"} ${s.hidden ? "opacity-60" : ""}`} data-agent={`edit.section.${s.id}`}>
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate font-semibold capitalize">
                      {partName(s)}
                      {s.hidden && <span className="badge ml-2">{e.hiddenTag}</span>}
                    </span>
                    <button type="button" title={e.askAbout} aria-label={e.askAbout} onClick={() => (setScope(s.id), askRef.current?.focus())} className="btn btn-ghost btn-icon btn-sm" data-agent={`edit.ask.${s.id}`}>
                      ✨
                    </button>
                    {!fixed(s) && (
                      <>
                        <button type="button" aria-label={e.up} title={e.up} disabled={i === 0 || fixed(doc.sections[i - 1])} onClick={() => move(i, -1)} className="btn btn-ghost btn-icon btn-sm" data-agent={`edit.up.${s.id}`}>
                          ↑
                        </button>
                        <button type="button" aria-label={e.down} title={e.down} disabled={!doc.sections[i + 1] || fixed(doc.sections[i + 1])} onClick={() => move(i, 1)} className="btn btn-ghost btn-icon btn-sm" data-agent={`edit.down.${s.id}`}>
                          ↓
                        </button>
                      </>
                    )}
                  </div>
                  <div className="mt-2 flex items-center gap-1.5 text-sm">
                    <span className="mr-1 text-app-muted">{e.layout}</span>
                    {LAYOUTS.filter((l) => s.type !== "footer" || l !== "C").map((l: Layout) => (
                      <button key={l} type="button" onClick={() => setSection(s.id, { layout: l })} aria-pressed={s.layout === l} className={`btn btn-sm btn-icon ${s.layout === l ? "btn-soft !text-brand ring-1 ring-brand" : "btn-secondary"}`} data-agent={`edit.layout.${s.id}.${l}`}>
                        {l}
                      </button>
                    ))}
                    {s.type !== "hero" && (
                      <button type="button" onClick={() => setSection(s.id, { hidden: !s.hidden })} className="btn btn-secondary btn-sm ml-auto" data-agent={`edit.toggle.${s.id}`}>
                        {s.hidden ? e.show : e.hide}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* Theme */}
          {uniqueThemes.length > 1 && (
            <section className="card p-4">
              <h2 className="font-semibold">{e.themeTitle}</h2>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {uniqueThemes.map((th, n) => {
                  const on = same(th.palette, doc.theme.palette) && same(th.fonts, doc.theme.fonts);
                  return (
                    <button key={n} type="button" onClick={() => change({ ...doc, theme: th })} aria-pressed={on} className={`overflow-hidden rounded-lg border text-left transition ${on ? "border-brand ring-2 ring-brand" : "border-line hover:border-line-strong"}`} data-agent={`edit.theme.${n}`}>
                      <SiteTheme theme={th}>
                        <div className="flex h-8">
                          {(["bg", "primary", "accent", "text"] as const).map((k) => (
                            <span key={k} className="flex-1" style={{ background: th.palette[k] }} />
                          ))}
                        </div>
                      </SiteTheme>
                      <span className="block px-2 py-1.5 text-xs">
                        <span className="block font-semibold">{e.themeFrom(n + 1)}</span>
                        <span className="text-app-muted">{FONT_LABELS[th.fonts.heading]}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
          <p className="px-1 text-sm text-app-muted">{e.photosHint}</p>
        </aside>

        {/* Live preview of the working copy */}
        <div className={`relative overflow-hidden rounded-xl border border-line shadow-[var(--shadow-sm)] transition ${thinking ? "opacity-60" : ""}`} data-agent="edit.preview">
          <PhotoEditContext.Provider value={photoEdit}>
            <SiteRenderer doc={doc} profile={previewProfile} />
          </PhotoEditContext.Provider>
        </div>
      </div>
    </div>
  );
}
