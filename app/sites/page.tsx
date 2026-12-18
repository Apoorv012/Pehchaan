import Link from "next/link";
import { Suspense } from "react";
import { logout } from "@/app/login/actions";
import { AppHeader } from "@/components/ui/AppHeader";
import { requireAccount } from "@/lib/auth/session";
import { db } from "@/lib/db/mongo";
import { Account, Business, type BusinessDoc } from "@/lib/db/models";
import { strings } from "@/lib/i18n";
import { stepIndex, stepPath, VISIBLE_STEPS } from "@/lib/onboarding/steps";

const when = (d: Date) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

async function Sites() {
  const me = await requireAccount("/sites");
  await db();
  const [account, sites] = await Promise.all([
    Account.findById(me, { phone: 1 }).lean(),
    Business.find({ owner: me }, { slug: 1, status: 1, "profile.name": 1, "profile.language": 1, "profile.category": 1, updatedAt: 1 })
      .sort({ updatedAt: -1 })
      .lean<(Pick<BusinessDoc, "_id" | "slug" | "status" | "profile"> & { updatedAt: Date })[]>(),
  ]);

  return (
    <>
    <AppHeader wide={false}>
      <form action={logout} className="flex items-center gap-3">
        <span className="hidden text-sm text-app-muted sm:inline">{account?.phone}</span>
        <button type="submit" className="btn btn-secondary btn-sm" data-agent="sites.logout">
          Log out
        </button>
      </form>
    </AppHeader>
    <main className="page flex-1 py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">My websites</h1>
          <p className="mt-1 text-app-muted" lang="hi">मेरी वेबसाइटें</p>
        </div>
        <Link href="/start" className="btn btn-primary" data-agent="sites.new">
          <span aria-hidden>+</span> New website
          <span className="font-normal opacity-80" lang="hi">· नई वेबसाइट</span>
        </Link>
      </div>

      {sites.length === 0 ? (
        <div className="card mt-8 flex flex-col items-center px-6 py-14 text-center">
          <span className="icon-tile size-12 text-2xl">🏪</span>
          <h2 className="mt-4 text-lg font-semibold">No websites yet</h2>
          <p className="mt-1 max-w-sm text-app-muted">Make your first one. It takes about 10 minutes, and you can talk instead of typing.</p>
          <Link href="/start" className="btn btn-primary mt-6">
            Make my website →
          </Link>
        </div>
      ) : (
        <ul className="mt-8 space-y-3">
          {sites.map((b) => {
            const id = String(b._id);
            const live = b.status === "published";
            const t = strings(b.profile.language ?? "en");
            const step = live ? null : b.status;
            return (
              <li key={id} className="card card-pad" data-agent={`sites.item.${id}`}>
                <div className="flex items-start gap-4">
                  <span className="icon-tile text-base font-semibold">{(b.profile.name || "?").slice(0, 1).toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-lg font-semibold">{b.profile.name || "Untitled website"}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-app-muted">
                      {live ? (
                        <span className="badge badge-green">● Live</span>
                      ) : (
                        <span className="badge badge-amber">
                          Draft · step {stepIndex(step!) + 1} of {VISIBLE_STEPS.length}: {t.steps[step as keyof typeof t.steps]}
                        </span>
                      )}
                      <span>Changed {when(b.updatedAt)}</span>
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                  {live ? (
                    <>
                      <Link href={`/dashboard/${id}`} className="btn btn-primary btn-sm" data-agent={`sites.manage.${id}`}>
                        Manage
                      </Link>
                      <Link href={`/dashboard/${id}/edit`} className="btn btn-secondary btn-sm" data-agent={`sites.edit.${id}`}>
                        ✎ Edit design
                      </Link>
                      <a href={`/s/${b.slug}`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
                        View site ↗
                      </a>
                    </>
                  ) : (
                    <Link href={stepPath(id, b.status)} className="btn btn-primary btn-sm" data-agent={`sites.continue.${id}`}>
                      Continue →
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
    </>
  );
}

export default function SitesPage() {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <Sites />
    </Suspense>
  );
}
