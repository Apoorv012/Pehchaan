import { Suspense } from "react";
import { requireAccount } from "@/lib/auth/session";
import { AppHeader } from "@/components/ui/AppHeader";
import { LANGUAGES, strings } from "@/lib/i18n";
import { startOnboarding } from "./actions";

/** Making a website needs an account: log in first, then pick a language and start. */
export default function StartPage() {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <Start />
    </Suspense>
  );
}

/** Pick a language, then start. Each language button submits the form with its own value. */
async function Start() {
  await requireAccount("/start");
  const en = strings("en");
  const hi = strings("hi");
  return (
    <>
    <AppHeader wide={false} />
    <main className="page flex flex-1 flex-col justify-center py-16">
      <span className="badge badge-brand w-fit">About 10 minutes</span>
      <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight">{en.start.title}</h1>
      <p className="mt-1 text-2xl text-app-muted" lang="hi">{hi.start.title}</p>
      <p className="mt-5 max-w-xl text-lg leading-relaxed text-app-muted">{en.start.subtitle}</p>

      <form action={startOnboarding} className="mt-10">
        <p className="label">
          {en.start.pickLanguage} <span className="font-normal text-app-muted" lang="hi">/ {hi.start.pickLanguage}</span>
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="submit"
              name="lang"
              value={l.code}
              data-agent={`start.lang.${l.code}`}
              className="card card-link group flex items-center justify-between p-5 text-left hover:!border-brand"
            >
              <span>
                <span className="block text-xl font-semibold" lang={l.code}>{l.native}</span>
                <span className="mt-0.5 block text-sm text-app-muted" lang={l.code}>{strings(l.code).start.begin}</span>
              </span>
              <span aria-hidden className="btn btn-primary btn-icon transition group-hover:translate-x-0.5">
                →
              </span>
            </button>
          ))}
        </div>
      </form>
    </main>
    </>
  );
}
