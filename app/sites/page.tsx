import Link from "next/link";
import { Suspense } from "react";
import { logout } from "@/app/login/actions";
import { AppHeader } from "@/components/ui/AppHeader";
import { requireAccount } from "@/lib/auth/session";
import { backend } from "@/lib/backend/client";
import { strings } from "@/lib/i18n";
import { uiLang } from "@/lib/i18n/server";
import { stepIndex, stepPath, VISIBLE_STEPS } from "@/lib/onboarding/steps";

const when = (d: Date | string, lang: string) => new Date(d).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric" });

async function Sites() {
  await requireAccount("/sites"); // then the backend lists the sites of the account this request is logged in as
  const { phone, sites } = await backend("listSites");
  const lang = await uiLang();
  const t = strings(lang);
  const s = t.sites;

  return (
    <div className="flex flex-1 flex-col" lang={lang}>
    <AppHeader wide={false} lang={lang}>
      <form action={logout} className="flex items-center gap-3">
        <span className="hidden text-sm text-app-muted sm:inline">{phone}</span>
        <button type="submit" className="btn btn-secondary btn-sm" data-agent="sites.logout">
          {t.app.logOut}
        </button>
      </form>
    </AppHeader>
    <main className="page flex-1 py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{s.title}</h1>
        </div>
        <Link href="/start" className="btn btn-primary" data-agent="sites.new">
          <span aria-hidden>+</span> {s.newSite}
        </Link>
      </div>

      {sites.length === 0 ? (
        <div className="card mt-8 flex flex-col items-center px-6 py-14 text-center">
          <span className="icon-tile size-12 text-2xl">🏪</span>
          <h2 className="mt-4 text-lg font-semibold">{s.emptyTitle}</h2>
          <p className="mt-1 max-w-sm text-app-muted">{s.emptyText}</p>
          <Link href="/start" className="btn btn-primary mt-6">
            {s.emptyCta}
          </Link>
        </div>
      ) : (
        <ul className="mt-8 space-y-3">
          {sites.map((b) => {
            const id = String(b._id);
            const live = b.status === "published";
            const step = live ? null : b.status;
            return (
              <li key={id} className="card card-pad" data-agent={`sites.item.${id}`}>
                <div className="flex items-start gap-4">
                  <span className="icon-tile text-base font-semibold">{(b.profile.name || "?").slice(0, 1).toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-lg font-semibold">{b.profile.name || s.untitled}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-app-muted">
                      {live ? (
                        <span className="badge badge-green">● {s.live}</span>
                      ) : (
                        <span className="badge badge-amber">{s.draft(stepIndex(step!) + 1, VISIBLE_STEPS.length, t.steps[step as keyof typeof t.steps])}</span>
                      )}
                      <span>{s.changed(when(b.updatedAt, lang))}</span>
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                  {live ? (
                    <>
                      <Link href={`/dashboard/${id}`} className="btn btn-primary btn-sm" data-agent={`sites.manage.${id}`}>
                        {s.manage}
                      </Link>
                      <Link href={`/dashboard/${id}/edit`} className="btn btn-secondary btn-sm" data-agent={`sites.edit.${id}`}>
                        {s.edit}
                      </Link>
                      <a href={`/s/${b.slug}`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
                        {s.view}
                      </a>
                    </>
                  ) : (
                    <Link href={stepPath(id, b.status)} className="btn btn-primary btn-sm" data-agent={`sites.continue.${id}`}>
                      {s.continue}
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
    </div>
  );
}

export default function SitesPage() {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <Sites />
    </Suspense>
  );
}
