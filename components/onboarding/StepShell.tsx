import Link from "next/link";
import type { Lang } from "@/lib/i18n";
import { strings } from "@/lib/i18n";
import { VISIBLE_STEPS, type OnboardingStep } from "@/lib/onboarding/steps";

/** Header with progress for every onboarding step. Big, calm, one thing per screen. */
export function StepShell({
  lang,
  step,
  title,
  subtitle,
  children,
  wide = false,
}: {
  lang: Lang;
  step: Exclude<OnboardingStep, "published">;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const t = strings(lang);
  const current = VISIBLE_STEPS.indexOf(step);
  return (
    <div className="flex min-h-screen flex-col" lang={lang}>
      <header className="sticky top-0 z-20 border-b border-line bg-app-bg/90 backdrop-blur">
        <div className={`mx-auto flex w-full items-center gap-4 px-5 py-3 ${wide ? "max-w-6xl" : "max-w-2xl"}`}>
          <Link href="/" className="text-sm font-semibold uppercase tracking-[0.2em] text-brand">
            Pehchaan
          </Link>
          <div className="ml-auto text-sm text-app-muted">
            {t.common.stepOf(current + 1, VISIBLE_STEPS.length)} · <span className="font-medium text-app-ink">{t.steps[step]}</span>
          </div>
        </div>
        <ol className={`mx-auto flex w-full gap-1.5 px-5 pb-3 ${wide ? "max-w-6xl" : "max-w-2xl"}`} aria-label="Progress">
          {VISIBLE_STEPS.map((s, i) => (
            <li
              key={s}
              aria-current={i === current ? "step" : undefined}
              title={t.steps[s]}
              className={`h-1.5 flex-1 rounded-full ${i < current ? "bg-brand" : i === current ? "bg-brand/60" : "bg-line"}`}
            />
          ))}
        </ol>
      </header>
      <main className={`mx-auto w-full flex-1 px-5 py-8 ${wide ? "max-w-6xl" : "max-w-2xl"}`}>
        <h1 className="text-3xl font-semibold leading-tight">{title}</h1>
        {subtitle && <p className="mt-2 text-lg text-app-muted">{subtitle}</p>}
        <div className="mt-8">{children}</div>
      </main>
    </div>
  );
}
