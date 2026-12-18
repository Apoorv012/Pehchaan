"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { resetDemoShop, type SaveResult } from "@/app/dashboard/actions";
import { TABS, type Tab } from "@/lib/copilot/actions";
import type { DashboardStats } from "@/lib/data/dashboard";
import { strings, type Lang } from "@/lib/i18n";
import { LangSwitch } from "@/components/ui/LangSwitch";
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
      <header className="sticky top-0 z-20 border-b border-line bg-app-bg/85 backdrop-blur-md">
        <div className="page flex h-14 items-center gap-2.5">
          <Link href={isDemo ? "/" : "/sites"} aria-label={isDemo ? "Pehchaan home" : "My websites"} title={isDemo ? undefined : "My websites"} className="grid size-7 shrink-0 place-items-center rounded-lg bg-[image:var(--app-gradient)] text-sm font-bold text-white" data-agent="dash.mySites">
            प
          </Link>
          <span aria-hidden className="text-lg text-line-strong">/</span>
          <p className="min-w-0 truncate font-semibold" data-agent="dash.shopName">{profile.name}</p>
          {isDemo && <span className="badge badge-brand hidden shrink-0 sm:inline-flex">{t.demo}</span>}
          <span className="ml-auto shrink-0">
            <LangSwitch lang={lang} />
          </span>
          <a href={siteUrl} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm shrink-0" data-agent="dash.viewSite">
            <span className="hidden sm:inline">{t.viewSite} </span><span className="sm:hidden">{t.tabs.website} </span>↗
          </a>
        </div>
        <nav role="tablist" className="page flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {TABS.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              data-agent={`dash.tab.${k}`}
              className={`relative h-10 shrink-0 rounded-md px-3 text-[0.9375rem] font-medium transition after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full ${tab === k ? "text-app-ink after:bg-brand" : "text-app-muted hover:bg-black/[0.04] hover:text-app-ink after:bg-transparent"}`}
            >
              {t.tabs[k]}
            </button>
          ))}
        </nav>
      </header>

      {toast && (
        <p role="status" className={`fixed left-1/2 top-28 z-40 -translate-x-1/2 rounded-lg px-4 py-2.5 text-sm font-medium text-white shadow-[var(--shadow-md)] ${toast.ok ? "bg-app-ink" : "bg-[#c81e3a]"}`}>
          {toast.ok ? "✓ " : ""}
          {toast.text}
        </p>
      )}

      <main key={version} className="page flex-1 py-8 sm:py-10">
        {tab === "home" && (
          <div className="space-y-6">
            <div>
              <h1 className="text-3xl font-semibold tracking-tight">{t.greeting(profile.showOwnerName === false ? "" : (profile.ownerName ?? "").split(" ")[0])}</h1>
              <p className="mt-1.5 text-lg text-app-muted">{t.homeHint}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="card card-pad">
                <span className="icon-tile">💬</span>
                <p className="mt-4 text-3xl font-semibold tracking-tight">{stats.newEnquiries}</p>
                <p className="mt-1 text-sm text-app-muted">{t.stats.enquiries(stats.newEnquiries)}</p>
              </div>
              <div className="card card-pad">
                <span className="icon-tile bg-[#fff4dc] text-accent-amber">₹</span>
                <p className="mt-4 text-3xl font-semibold tracking-tight">{rupees(stats.unpaidTotal)}</p>
                <p className="mt-1 text-sm text-app-muted">
                  {t.stats.unpaid(stats.unpaidCount, rupees(stats.unpaidTotal))}
                  {stats.overdueCount > 0 && <span className="badge badge-red ml-1.5">· {t.stats.overdue(stats.overdueCount)}</span>}
                </p>
              </div>
            </div>
            <section>
              <h2 className="font-semibold">{t.tryTitle}</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {t.tryExamples(example.item, example.price).map((ex) => (
                  <li key={ex}>
                    <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("copilot:ask", { detail: ex }))} className="chip">
                      “{ex}”
                    </button>
                  </li>
                ))}
              </ul>
            </section>
            {isDemo && (
              <p className="text-sm text-app-muted">
                {t.demoNote}{" "}
                <button
                  type="button"
                  onClick={async () => {
                    await resetDemoShop(id);
                    router.refresh();
                  }}
                  className="font-medium text-app-ink underline underline-offset-4 hover:text-brand"
                  data-agent="dash.resetDemo"
                >
                  {t.demoReset}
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
