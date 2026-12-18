import Link from "next/link";
import { Suspense } from "react";
import { SiteRenderer } from "@/components/SiteRenderer";
import { Scaled } from "@/components/onboarding/choose/Scaled";
import { AppHeader } from "@/components/ui/AppHeader";
import { getBusinessBySlug } from "@/lib/data/business";
import { strings, type Strings } from "@/lib/i18n";
import { uiLang } from "@/lib/i18n/server";

/** The seeded demo shop (lib/db/seed.ts on the backend). */
const DEMO_SLUG = "meera-sweets";

/** The three ways into the demo shop, in the order of the strings in home.demos. */
const DEMOS = [
  { href: `/s/${DEMO_SLUG}`, agent: "home.demoSite" },
  { href: "/dashboard/demo", agent: "home.demoDashboard" },
  { href: `/preview/${DEMO_SLUG}/0`, agent: "home.demoDesigns" },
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
        <Link href="/sites" className="btn btn-ghost btn-sm" data-agent="home.mySites">
          {t.app.mySites}
        </Link>
        <Link href="/start" className="btn btn-primary btn-sm hidden sm:inline-flex">
          {t.app.startFree}
        </Link>
      </AppHeader>

      <main className="flex-1">
        <section className="page page-wide grid gap-12 py-12 sm:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start lg:gap-16">
          <div className="lg:pt-6">
            <p className="text-sm font-medium text-app-muted">{h.eyebrow}</p>
            <h1 className="mt-4 text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">{h.title}</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-app-muted">{h.lead}</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/start" className="btn btn-primary btn-lg">
                {h.start}
                <span aria-hidden>→</span>
              </Link>
              <Link href="/sites" className="btn btn-secondary btn-lg">
                {t.app.mySites}
              </Link>
            </div>
            <p className="mt-4 text-sm text-app-muted">{h.facts}</p>

            <div className="mt-10">
              <h2 className="text-sm font-semibold">{h.demoTitle}</h2>
              <ul className="card mt-3 divide-y divide-[var(--app-line)] overflow-hidden">
                {DEMOS.map((d, i) => (
                  <li key={d.href}>
                    <Link href={d.href} data-agent={d.agent} className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-[#f7f7f9]">
                      <span className="grid size-7 shrink-0 place-items-center rounded-md border border-line text-xs font-semibold text-app-muted">{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{h.demos[i].title}</span>
                        <span className="block text-sm text-app-muted">{h.demos[i].text}</span>
                      </span>
                      <span aria-hidden className="text-app-subtle transition group-hover:translate-x-0.5 group-hover:text-app-ink">
                        →
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <Suspense fallback={<div className="card h-[460px] lg:h-[585px]" />}>
            <DemoPreview h={h} />
          </Suspense>
        </section>

        <section className="border-t border-line bg-card">
          <div className="page page-wide py-14 sm:py-20">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{h.howTitle}</h2>
            <ol className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {h.steps.map((s, i) => (
                <li key={s.title} className="border-t border-line-strong pt-5">
                  <p className="text-sm font-semibold tabular-nums text-brand">{String(i + 1).padStart(2, "0")}</p>
                  <h3 className="mt-2 font-semibold">{s.title}</h3>
                  <p className="mt-1.5 leading-relaxed text-app-muted">{s.text}</p>
                </li>
              ))}
            </ol>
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

/** The demo shop's real website, live and scaled down: the product's actual output, not a mock-up. */
async function DemoPreview({ h }: { h: Strings["home"] }) {
  const biz = await getBusinessBySlug(DEMO_SLUG).catch(() => null);
  if (!biz?.site) return null;
  return (
    <figure className="card overflow-hidden shadow-[var(--shadow-md)]">
      <figcaption className="flex items-center gap-3 border-b border-line px-4 py-2.5 text-sm">
        <span className="min-w-0 flex-1 truncate text-app-muted">{h.previewCaption}</span>
        <Link href={`/s/${DEMO_SLUG}`} className="btn btn-ghost btn-sm shrink-0">
          {h.openSite} <span aria-hidden>↗</span>
        </Link>
      </figcaption>
      {/* A picture of the site: its own links and buttons don't work here (Scaled blocks them). */}
      <div className="h-[420px] overflow-hidden sm:h-[460px] lg:h-[540px]">
        <Scaled>
          <SiteRenderer doc={biz.site} profile={biz.profile} />
        </Scaled>
      </div>
    </figure>
  );
}
