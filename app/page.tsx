import Link from "next/link";
import { Suspense } from "react";
import { AppHeader } from "@/components/ui/AppHeader";
import { strings } from "@/lib/i18n";
import { uiLang } from "@/lib/i18n/server";

const STEPS = [
  { icon: "🎙️", tone: "bg-brand-soft" },
  { icon: "🎨", tone: "bg-[#ffe8f1]" },
  { icon: "📲", tone: "bg-[#e3f6ea]" },
];

const DEMOS = [
  { href: "/s/meera-sweets", icon: "🌐", tone: "bg-[#e5f4fb]" },
  { href: "/dashboard/demo", icon: "📊", tone: "bg-brand-soft" },
  { href: "/preview/meera-sweets/0", icon: "✨", tone: "bg-[#fff2d9]" },
];

export default function Home() {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <HomeBody />
    </Suspense>
  );
}

/** In the language picked with the header switch (English until they pick). */
async function HomeBody() {
  const lang = await uiLang();
  const t = strings(lang);
  const h = t.home;
  return (
    <div className="flex flex-1 flex-col" lang={lang}>
      <AppHeader lang={lang}>
        <Link href="/sites" className="btn btn-ghost btn-sm hidden sm:inline-flex" data-agent="home.mySites">
          {t.app.mySites}
        </Link>
        <Link href="/start" className="btn btn-primary btn-sm">
          {t.app.startFree}
        </Link>
      </AppHeader>

      <main className="flex-1">
        {/* Hero */}
        <section className="page page-wide grid items-center gap-12 py-16 sm:py-24 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <span className="badge badge-brand">{h.badge}</span>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.08] tracking-tight sm:text-6xl">
              {h.title1}
              <br />
              <span className="gradient-text">{h.title2}</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-app-muted">{h.lead}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/start" className="btn btn-primary btn-lg">
                {h.start}
                <span aria-hidden>→</span>
              </Link>
              <Link href="/s/meera-sweets" className="btn btn-secondary btn-lg">
                {h.seeSite}
              </Link>
            </div>
            <p className="mt-6 text-sm text-app-muted">{h.facts}</p>
          </div>

          {/* What talking to Pehchaan looks like */}
          <div className="card overflow-hidden shadow-[var(--shadow-md)]">
            <div className="flex items-center gap-2 border-b border-line px-4 py-3">
              <span className="size-2.5 rounded-full bg-[#ff5f57]" />
              <span className="size-2.5 rounded-full bg-[#febc2e]" />
              <span className="size-2.5 rounded-full bg-[#28c840]" />
              <span className="ml-2 text-sm font-medium text-app-muted">{h.chatTitle}</span>
              <span className="badge badge-green ml-auto">● {h.listening}</span>
            </div>
            <div className="space-y-3 p-5">
              {h.chat.map((line, i) =>
                i % 2 === 0 ? (
                  <p key={i} className="w-fit max-w-[85%] rounded-xl rounded-bl-sm bg-[#f3f3f6] px-4 py-2.5">{line}</p>
                ) : (
                  <p key={i} className="ml-auto w-fit max-w-[85%] rounded-xl rounded-br-sm bg-brand px-4 py-2.5 text-white">{line}</p>
                ),
              )}
            </div>
            <div className="grid grid-cols-3 border-t border-line text-center">
              {[
                [h.stats.visits, "312", "text-brand"],
                [h.stats.whatsapp, "41", "text-accent-green"],
                [h.stats.calls, "18", "text-accent-pink"],
              ].map(([label, n, tone]) => (
                <div key={label} className="border-line px-3 py-4 [&:not(:last-child)]:border-r">
                  <p className={`text-2xl font-semibold tracking-tight ${tone}`}>{n}</p>
                  <p className="mt-0.5 text-xs text-app-muted">{label} {h.stats.week}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="border-y border-line bg-card">
          <div className="page page-wide py-16 sm:py-20">
            <p className="eyebrow">{h.howEyebrow}</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">{h.howTitle}</h2>
            <div className="mt-10 grid gap-4 sm:grid-cols-3">
              {STEPS.map((s, i) => (
                <div key={s.icon} className="card card-pad">
                  <div className="flex items-center justify-between">
                    <span className={`icon-tile ${s.tone}`}>{s.icon}</span>
                    <span className="text-sm font-medium text-app-subtle">0{i + 1}</span>
                  </div>
                  <h3 className="mt-5 text-lg font-semibold">{h.steps[i].title}</h3>
                  <p className="mt-1.5 leading-relaxed text-app-muted">{h.steps[i].text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Demos */}
        <section className="page page-wide py-16 sm:py-20">
          <p className="eyebrow">{h.demoEyebrow}</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight">{h.demoTitle}</h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            {DEMOS.map((d, i) => (
              <Link key={d.href} href={d.href} className="card card-pad card-link group flex flex-col">
                <span className={`icon-tile ${d.tone}`}>{d.icon}</span>
                <h3 className="mt-5 font-semibold">{h.demos[i].title}</h3>
                <p className="mt-1 text-app-muted">{h.demos[i].text}</p>
                <span className="mt-4 text-sm font-medium text-brand">
                  {h.open} <span className="inline-block transition group-hover:translate-x-0.5">→</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="page page-wide flex h-16 items-center justify-between text-sm text-app-muted">
          <span>{t.app.madeIn}</span>
          <Link href="/sites" className="hover:text-app-ink">
            {t.app.mySites}
          </Link>
        </div>
      </footer>
    </div>
  );
}
