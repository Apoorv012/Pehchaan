"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setItemPhoto, setShopPhoto } from "@/app/photo-actions";
import { finaliseChoice, makeVersions, savePicks } from "@/app/start/choose-actions";
import { PhotoEditContext, type PhotoTarget } from "@/components/sections/PhotoSlot";
import { SectionView, SiteRenderer, SiteTheme } from "@/components/SiteRenderer";
import type { VersionMeta } from "@/lib/db/models";
import { strings, type Lang } from "@/lib/i18n";
import type { BusinessProfile } from "@/lib/profile/schema";
import { alternatives, assemble, availableTypes, currentPick, type Picks } from "@/lib/site/assemble";
import { FONT_LABELS } from "@/lib/site/fonts";
import type { SectionType, SiteDoc, Theme } from "@/lib/site/schema";
import { Scaled } from "./Scaled";

type Props = { id: string; lang: Lang; profile: BusinessProfile; versions: SiteDoc[]; meta: VersionMeta[]; initialPicks: Picks };

export function Chooser({ id, lang, profile, versions, meta, initialPicks }: Props) {
  const [picks, setPicks] = useState<Picks>(initialPicks);
  const [history, setHistory] = useState<Picks[]>([]);
  const [saving, start] = useTransition();

  const change = (next: Picks) => {
    setHistory((h) => [...h.slice(-30), picks]);
    setPicks(next);
    void savePicks(id, next);
  };
  const undo = () => {
    const prev = history.at(-1);
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setPicks(prev);
    void savePicks(id, prev);
  };

  if (picks.base === undefined) return <Compare lang={lang} profile={profile} versions={versions} meta={meta} onPick={(i) => {
          change({ base: i, theme: i, sections: {} });
          window.scrollTo({ top: 0 });
        }} id={id} />;

  return (
    <Customise
      id={id}
      lang={lang}
      profile={profile}
      versions={versions}
      picks={picks}
      onChange={change}
      onUndo={history.length ? undo : undefined}
      onCompare={() => change({})}
      saving={saving}
      onFinalise={() => start(async () => void (await finaliseChoice(id, picks)))}
    />
  );
}

// ---------------------------------------------------------------- compare

function Swatches({ theme }: { theme: Theme }) {
  const p = theme.palette;
  return (
    <span className="flex -space-x-1" aria-hidden>
      {[p.bg, p.primary, p.accent, p.text].map((c, i) => (
        <span key={i} className="h-5 w-5 rounded-full border-2 border-white shadow-sm" style={{ background: c }} />
      ))}
    </span>
  );
}

function Compare({ id, lang, profile, versions, meta, onPick }: { id: string; lang: Lang; profile: BusinessProfile; versions: SiteDoc[]; meta: VersionMeta[]; onPick: (i: number) => void }) {
  const t = strings(lang).choose;
  const [tab, setTab] = useState(0);
  const [remaking, startRemake] = useTransition();
  const scrollers = useRef<(HTMLDivElement | null)[]>([]);
  const syncing = useRef(false);

  // Scroll all three together, so the owner compares the same part of each site.
  const onScroll = (from: number) => {
    if (syncing.current) return;
    const src = scrollers.current[from];
    if (!src) return;
    const ratio = src.scrollTop / Math.max(1, src.scrollHeight - src.clientHeight);
    syncing.current = true;
    scrollers.current.forEach((el, i) => {
      if (el && i !== from) el.scrollTop = ratio * (el.scrollHeight - el.clientHeight);
    });
    requestAnimationFrame(() => (syncing.current = false));
  };

  return (
    <div>
      {/* Phones: one design at a time */}
      <div className="mb-4 flex gap-2 md:hidden" role="tablist">
        {versions.map((_, i) => (
          <button key={i} role="tab" aria-selected={tab === i} onClick={() => setTab(i)} className={`flex-1 rounded-full px-3 py-2 font-semibold ${tab === i ? "bg-brand text-white" : "bg-card"}`}>
            {t.version(i + 1)}
          </button>
        ))}
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        {versions.map((doc, i) => (
          <article key={i} className={`flex-col overflow-hidden rounded-3xl border-2 border-line bg-card shadow-sm transition hover:-translate-y-0.5 hover:border-brand hover:shadow-xl ${tab === i ? "flex" : "hidden md:flex"}`} data-agent={`choose.version.${i + 1}`}>
            <header className="space-y-1.5 p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xl font-semibold">{t.version(i + 1)}</h2>
                <Swatches theme={doc.theme} />
              </div>
              <p className="text-app-muted">{meta[i]?.label[lang] ?? doc.direction}</p>
              <p className="text-sm text-app-muted">
                {doc.theme.name} · {FONT_LABELS[doc.theme.fonts.heading]}
                {meta[i] && !meta[i].usedAi && <span className="ml-2 rounded-full bg-line px-2 py-0.5 text-xs">{t.template}</span>}
              </p>
            </header>
            <div
              ref={(el) => void (scrollers.current[i] = el)}
              onScroll={() => onScroll(i)}
              onClick={() => onPick(i)}
              title={t.startHere}
              className="h-[62vh] cursor-pointer overflow-y-auto border-y border-line md:h-[68vh]"
            >
              <Scaled>
                <SiteRenderer doc={doc} profile={profile} />
              </Scaled>
            </div>
            <div className="p-4">
              <button type="button" onClick={() => onPick(i)} className="w-full rounded-full bg-brand px-5 py-3 text-lg font-semibold text-white shadow-md transition hover:brightness-110" data-agent={`choose.start.${i + 1}`}>
                {t.startHere}
              </button>
            </div>
          </article>
        ))}
      </div>
      <div className="mt-6 text-center">
        <button
          type="button"
          disabled={remaking}
          onClick={() => startRemake(async () => void ((await makeVersions(id, { again: true })).ok && window.location.reload()))}
          className="font-medium text-app-muted underline underline-offset-4 disabled:opacity-50"
          data-agent="choose.remake"
        >
          {remaking ? t.making : `↻ ${t.remake}`}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- customise

type CustomiseProps = {
  id: string;
  lang: Lang;
  profile: BusinessProfile;
  versions: SiteDoc[];
  picks: Picks;
  onChange: (p: Picks) => void;
  onUndo?: () => void;
  onCompare: () => void;
  onFinalise: () => void;
  saving: boolean;
};

function Customise({ id, lang, profile, versions, picks, onChange, onUndo, onCompare, onFinalise, saving }: CustomiseProps) {
  const t = strings(lang).choose;
  const [drawer, setDrawer] = useState<SectionType | "theme" | null>(null);
  const doc = assemble(versions, picks)!;
  const theme = doc.theme;

  const router = useRouter();
  // Owners can add or change any photo right on the site; it saves at once.
  const photoEdit = {
    businessId: id,
    lang,
    onPhoto: async (target: PhotoTarget, url: string | null) => {
      await ("shop" in target ? setShopPhoto(id, target.shop, url) : setItemPhoto(id, target.item, url));
      router.refresh();
    },
  };

  const setSection = (type: SectionType, from: number, layout: SiteDoc["sections"][number]["layout"], hidden?: boolean) =>
    onChange({ ...picks, sections: { ...picks.sections, [type]: { from, layout, ...(hidden ? { hidden } : {}) } } });

  return (
    <div className="pb-28">
      <div className="sticky top-[73px] z-10 -mx-5 mb-4 flex flex-wrap items-center gap-2 border-b border-line bg-app-bg/95 px-5 py-3 backdrop-blur">
        <button type="button" onClick={onCompare} className="rounded-full border-2 border-line px-4 py-2 font-medium" data-agent="choose.compare">
          ← {t.backToCompare}
        </button>
        <button type="button" onClick={() => setDrawer("theme")} className="flex items-center gap-2 rounded-full border-2 border-line px-4 py-2 font-medium" data-agent="choose.theme">
          <Swatches theme={theme} /> {t.coloursFonts}
        </button>
        <button type="button" onClick={onUndo} disabled={!onUndo} className="rounded-full border-2 border-line px-4 py-2 font-medium disabled:opacity-40" data-agent="choose.undo">
          ↶ {t.undo}
        </button>
      </div>

      <div className="overflow-hidden rounded-3xl border-2 border-line">
        <PhotoEditContext.Provider value={photoEdit}>
        <SiteTheme theme={theme}>
          {availableTypes(versions).map((type) => {
            const pick = currentPick(versions, picks, type);
            if (!pick) return null;
            const section = doc.sections.find((s) => s.type === type);
            return (
              <div key={type} className="group relative outline-offset-[-3px] transition hover:outline hover:outline-3 hover:outline-brand" data-agent={`choose.section.${type}`}>
                {pick.hidden || !section ? (
                  <div className="flex items-center justify-between gap-3 border-y border-dashed border-line bg-app-bg px-5 py-3 font-[family-name:var(--font-geist-sans)] text-app-muted">
                    <span>
                      {t.parts[type]} · {t.hidden}
                    </span>
                    <button type="button" onClick={() => setSection(type, pick.from, pick.layout, false)} className="rounded-full border-2 border-line bg-card px-4 py-1.5 font-semibold text-app-ink">
                      {t.show}
                    </button>
                  </div>
                ) : (
                  <>
                    <div
                      className="cursor-pointer"
                      onClick={() => setDrawer(type)}
                      onClickCapture={(e) => {
                        if ((e.target as HTMLElement).closest("a")) e.preventDefault();
                      }}
                    >
                      <SectionView section={section} profile={profile} theme={theme} />
                    </div>
                    <div className="absolute right-3 top-3 z-[5] flex gap-2">
                      <button type="button" onClick={() => setDrawer(type)} className="rounded-full bg-brand px-5 py-2.5 font-semibold text-white shadow-lg ring-2 ring-white hover:brightness-110" data-agent={`choose.change.${type}`}>
                        ✎ {t.changeThis}
                      </button>
                      {type !== "hero" && type !== "footer" && (
                        <button type="button" onClick={() => setSection(type, pick.from, pick.layout, true)} className="rounded-full bg-white/90 px-3 py-2 text-sm font-semibold text-black shadow-lg hover:bg-white" aria-label={t.hide} title={t.hide} data-agent={`choose.hide.${type}`}>
                          👁‍🗨
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </SiteTheme>
        </PhotoEditContext.Provider>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-app-bg/95 px-5 py-4 backdrop-blur">
        <div className="mx-auto max-w-6xl">
          <button type="button" onClick={onFinalise} disabled={saving} className="w-full rounded-full bg-brand px-6 py-4 text-lg font-semibold text-white disabled:opacity-60" data-agent="choose.finalise">
            {saving ? t.saving : `${t.finalise} →`}
          </button>
        </div>
      </div>

      {drawer && (
        <Drawer title={drawer === "theme" ? t.themeTitle : t.drawerTitle(t.parts[drawer])} closeLabel={t.close} onClose={() => setDrawer(null)}>
          {drawer === "theme" ? (
            <ThemeOptions lang={lang} versions={versions} current={picks.theme ?? picks.base ?? 0} onPick={(i) => onChange({ ...picks, theme: i })} />
          ) : (
            <SectionOptions
              lang={lang}
              profile={profile}
              versions={versions}
              theme={theme}
              type={drawer}
              current={currentPick(versions, picks, drawer)}
              onPick={(from, layout) => {
                setSection(drawer, from, layout);
                setDrawer(null);
              }}
            />
          )}
        </Drawer>
      )}
    </div>
  );
}

function Drawer({ title, closeLabel, onClose, children }: { title: string; closeLabel: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/40" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex h-full w-full max-w-xl flex-col bg-app-bg shadow-2xl" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === "Escape" && onClose()}>
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-xl font-semibold">{title}</h2>
          <button type="button" onClick={onClose} autoFocus className="rounded-full border-2 border-line px-4 py-1.5 font-semibold" data-agent="choose.drawer.close">
            {closeLabel}
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

function SectionOptions({
  lang,
  profile,
  versions,
  theme,
  type,
  current,
  onPick,
}: {
  lang: Lang;
  profile: BusinessProfile;
  versions: SiteDoc[];
  theme: Theme;
  type: SectionType;
  current: ReturnType<typeof currentPick>;
  onPick: (from: number, layout: SiteDoc["sections"][number]["layout"]) => void;
}) {
  const t = strings(lang).choose;
  const all = alternatives(versions, type);
  return (
    <div className="space-y-6">
      {versions.map((_, from) => {
        const group = all.filter((a) => a.from === from);
        if (!group.length) return null;
        return (
          <section key={from}>
            <h3 className="mb-2 font-semibold text-app-muted">{t.wordsFrom(from + 1)}</h3>
            <ul className="space-y-3">
              {group.map((a) => {
                const isCurrent = current?.from === a.from && current.layout === a.layout && !current.hidden;
                return (
                  <li key={a.layout}>
                    <button
                      type="button"
                      onClick={() => onPick(a.from, a.layout)}
                      className={`block w-full overflow-hidden rounded-2xl border-4 text-left transition ${isCurrent ? "border-brand" : "border-line hover:border-brand/50"}`}
                      data-agent={`choose.option.${type}.${a.from + 1}${a.layout}`}
                    >
                      <span className="flex items-center justify-between bg-card px-3 py-1.5 text-sm font-medium">
                        {t.layout(a.layout)}
                        {isCurrent && <span className="rounded-full bg-brand px-2 py-0.5 text-xs text-white">{t.current}</span>}
                      </span>
                      <span className="pointer-events-none block max-h-72 overflow-hidden">
                        <Scaled>
                          <SiteTheme theme={theme}>
                            <SectionView section={a.section} profile={profile} theme={theme} />
                          </SiteTheme>
                        </Scaled>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function ThemeOptions({ lang, versions, current, onPick }: { lang: Lang; versions: SiteDoc[]; current: number; onPick: (i: number) => void }) {
  const t = strings(lang).choose;
  return (
    <ul className="space-y-3">
      {versions.map((v, i) => {
        const th = v.theme;
        return (
          <li key={i}>
            <button type="button" onClick={() => onPick(i)} className={`block w-full overflow-hidden rounded-2xl border-4 text-left ${current === i ? "border-brand" : "border-line hover:border-brand/50"}`} data-agent={`choose.theme.${i + 1}`}>
              <SiteTheme theme={th}>
                <div className="p-5" style={{ background: "var(--bg)", color: "var(--text)" }}>
                  <p className="text-sm opacity-70">
                    {t.themeFrom(i + 1)} · {th.name}
                  </p>
                  <p className="site-h2 mt-1" style={{ fontFamily: "var(--font-heading)" }}>
                    {FONT_LABELS[th.fonts.heading]}
                  </p>
                  <p className="mt-1" style={{ fontFamily: "var(--font-body)" }}>
                    {FONT_LABELS[th.fonts.body]} · Aa Bb आ क ख
                  </p>
                  <div className="mt-4 flex items-center gap-2">
                    {Object.values(th.palette).map((c, j) => (
                      <span key={j} className="h-8 w-8 rounded-full border border-black/10" style={{ background: c }} />
                    ))}
                    <span className="site-btn site-btn-primary ml-auto">Button</span>
                  </div>
                </div>
              </SiteTheme>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
