import { Suspense } from "react";
import { requireAccount } from "@/lib/auth/session";
import { AppHeader } from "@/components/ui/AppHeader";
import { strings } from "@/lib/i18n";
import { uiLang } from "@/lib/i18n/server";
import { startOnboarding } from "./actions";

/** Making a website needs an account: log in first, then start. */
export default function StartPage() {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <Start />
    </Suspense>
  );
}

/** The questions come in the language picked with the header switch; the new website starts in it too. */
async function Start() {
  await requireAccount("/start");
  const lang = await uiLang();
  const t = strings(lang).start;
  return (
    <div className="flex flex-1 flex-col" lang={lang}>
      <AppHeader wide={false} lang={lang} />
      <main className="page flex flex-1 flex-col justify-center py-16">
        <span className="badge badge-brand w-fit">{t.time}</span>
        <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight">{t.title}</h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-app-muted">{t.subtitle}</p>
        <p className="mt-3 max-w-xl text-app-muted">{t.languageNote}</p>

        <form action={startOnboarding} className="mt-10">
          <input type="hidden" name="lang" value={lang} />
          <button type="submit" data-agent="start.begin" className="btn btn-primary btn-lg">
            {t.begin} <span aria-hidden>→</span>
          </button>
        </form>
      </main>
    </div>
  );
}
