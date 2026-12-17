import { LANGUAGES, strings } from "@/lib/i18n";
import { startOnboarding } from "./actions";

/** Pick a language, then start. Each language button submits the form with its own value. */
export default function StartPage() {
  const en = strings("en");
  const hi = strings("hi");
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-5 py-16">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-brand">Pehchaan</p>
      <h1 className="mt-4 text-4xl font-semibold leading-tight">{en.start.title}</h1>
      <p className="mt-1 text-2xl font-medium text-app-muted" lang="hi">{hi.start.title}</p>
      <p className="mt-5 text-lg text-app-muted">{en.start.subtitle}</p>

      <form action={startOnboarding} className="mt-10">
        <p className="text-lg font-medium">
          {en.start.pickLanguage} <span className="text-app-muted" lang="hi">/ {hi.start.pickLanguage}</span>
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="submit"
              name="lang"
              value={l.code}
              data-agent={`start.lang.${l.code}`}
              className="group flex items-center justify-between rounded-3xl border-2 border-line bg-card px-6 py-6 text-left transition hover:border-brand focus-visible:border-brand focus-visible:outline-none"
            >
              <span>
                <span className="block text-2xl font-semibold" lang={l.code}>{l.native}</span>
                <span className="mt-1 block text-app-muted" lang={l.code}>{strings(l.code).start.begin} →</span>
              </span>
              <span aria-hidden className="grid h-12 w-12 place-items-center rounded-full bg-brand text-xl text-white transition group-hover:translate-x-1">
                →
              </span>
            </button>
          ))}
        </div>
      </form>
    </main>
  );
}
