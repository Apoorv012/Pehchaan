"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { resetDemoShop, type SaveResult } from "@/app/dashboard/actions";
import { TABS, type Tab } from "@/lib/copilot/actions";
import type { DashboardStats } from "@/lib/data/dashboard";
import { strings, type Lang } from "@/lib/i18n";
import type { BusinessProfile } from "@/lib/profile/schema";
import type { SiteDoc } from "@/lib/site/schema";
import { Copilot } from "./Copilot";
import { DetailsPanel, HoursPanel, MenuPanel, PhotosPanel, WebsitePanel } from "./Panels";

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function Dashboard({
  id,
  lang,
  profile,
  site,
  stats,
  siteUrl,
  version,
  serverVoice,
  isDemo = false,
}: {
  id: string;
  lang: Lang;
  profile: BusinessProfile;
  site?: SiteDoc;
  stats: DashboardStats;
  siteUrl: string;
  version: string; // changes when the business is saved; remounts the panels with fresh data
  serverVoice: boolean;
  isDemo?: boolean;
}) {
  const t = strings(lang).dash;
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("home");
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  // A price example from their own menu: the first priced item, about 10% up, rounded.
  const priced = profile.offerings.find((o) => /\d/.test(o.price ?? ""));
  const now = priced ? Number((priced.price ?? "").replace(/[^\d]/g, "").slice(0, 7)) : 0;
  const example = { item: priced?.name, price: now ? String(Math.max(10, Math.round((now * 1.1) / 10) * 10)) : undefined };
  const waiter = useRef<((r: SaveResult | null) => void) | null>(null);

  const onSaved = (r: SaveResult) => {
    setToast({ ok: r.ok, text: r.ok ? t.saved : t.saveFailed });
    setTimeout(() => setToast(null), 4000);
    waiter.current?.(r);
    waiter.current = null;
    if (r.ok) router.refresh();
  };
  // The co-pilot waits for the Save its clicks trigger, to know whether it really worked.
  const waitForSave = (ms: number) =>
    new Promise<SaveResult | null>((resolve) => {
      waiter.current = resolve;
      setTimeout(() => {
        if (waiter.current === resolve) {
          waiter.current = null;
          resolve(null);
        }
      }, ms);
    });

  return (
    <div className="flex min-h-screen flex-col pb-28" lang={lang}>
      <header className="sticky top-0 z-20 border-b border-line bg-app-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-5 py-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand">Pehchaan</p>
            <p className="truncate text-lg font-semibold" data-agent="dash.shopName">{profile.name}</p>
          </div>
          <a href={siteUrl} target="_blank" rel="noreferrer" className="ml-auto shrink-0 rounded-full border-2 border-line px-4 py-2 font-semibold hover:border-brand" data-agent="dash.viewSite">
            <span className="hidden sm:inline">{t.viewSite} </span><span className="sm:hidden">{t.tabs.website} </span>↗
          </a>
        </div>
        <nav role="tablist" className="mx-auto flex max-w-3xl gap-1 overflow-x-auto px-3 pb-2">
          {TABS.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              data-agent={`dash.tab.${k}`}
              className={`shrink-0 rounded-full px-4 py-2 font-semibold transition ${tab === k ? "bg-brand text-white" : "text-app-muted hover:bg-line/50"}`}
            >
              {t.tabs[k]}
            </button>
          ))}
        </nav>
      </header>

      {toast && (
        <p role="status" className={`fixed left-1/2 top-28 z-40 -translate-x-1/2 rounded-full px-5 py-2.5 font-semibold shadow-lg ${toast.ok ? "bg-green-700 text-white" : "bg-red-700 text-white"}`}>
          {toast.ok ? "✓ " : ""}
          {toast.text}
        </p>
      )}

      <main key={version} className="mx-auto w-full max-w-3xl flex-1 px-5 py-6">
        {tab === "home" && (
          <div className="space-y-6">
            <div>
              <h1 className="text-3xl font-semibold">{t.greeting(profile.showOwnerName === false ? "" : (profile.ownerName ?? "").split(" ")[0])}</h1>
              <p className="mt-2 text-lg text-app-muted">{t.homeHint}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-3xl border-2 border-line bg-card p-5">
                <p className="text-3xl font-semibold">{stats.newEnquiries}</p>
                <p className="mt-1 text-app-muted">{t.stats.enquiries(stats.newEnquiries)}</p>
              </div>
              <div className="rounded-3xl border-2 border-line bg-card p-5">
                <p className="text-3xl font-semibold">{rupees(stats.unpaidTotal)}</p>
                <p className="mt-1 text-app-muted">
                  {t.stats.unpaid(stats.unpaidCount, rupees(stats.unpaidTotal))}
                  {stats.overdueCount > 0 && <span className="ml-1 font-semibold text-red-700">· {t.stats.overdue(stats.overdueCount)}</span>}
                </p>
              </div>
            </div>
            <section>
              <h2 className="text-lg font-semibold">{t.tryTitle}</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {t.tryExamples(example.item, example.price).map((ex) => (
                  <li key={ex}>
                    <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("copilot:ask", { detail: ex }))} className="rounded-full border-2 border-line bg-card px-4 py-2 text-left hover:border-brand">
                      “{ex}”
                    </button>
                  </li>
                ))}
              </ul>
            </section>
            {isDemo && (
              <p className="text-sm text-app-muted">
                This is a demo shop. Change anything you like, then{" "}
                <button
                  type="button"
                  onClick={async () => {
                    await resetDemoShop(id);
                    router.refresh();
                  }}
                  className="font-medium underline underline-offset-4 hover:text-brand"
                  data-agent="dash.resetDemo"
                >
                  reset it
                </button>
                .
              </p>
            )}
          </div>
        )}
        {tab === "details" && <DetailsPanel id={id} lang={lang} profile={profile} onSaved={onSaved} />}
        {tab === "menu" && <MenuPanel id={id} lang={lang} offerings={profile.offerings} onSaved={onSaved} />}
        {tab === "photos" && <PhotosPanel id={id} lang={lang} profile={profile} onSaved={onSaved} />}
        {tab === "hours" && <HoursPanel id={id} lang={lang} profile={profile} onSaved={onSaved} />}
        {tab === "website" && <WebsitePanel id={id} lang={lang} site={site} onSaved={onSaved} />}
      </main>

      <Copilot id={id} lang={lang} serverVoice={serverVoice} waitForSave={waitForSave} />
      <Link href="/" className="sr-only">
        Pehchaan
      </Link>
    </div>
  );
}
