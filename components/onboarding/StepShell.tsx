import { Logo } from "@/components/ui/AppHeader";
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
      <header className="sticky top-0 z-20 border-b border-line bg-app-bg/85 backdrop-blur-md">
        <div className={`page flex h-14 items-center gap-4 ${wide ? "page-wide" : ""}`}>
          <Logo />
          <div className="ml-auto flex items-center gap-2 text-sm text-app-muted">
            <span className="badge">{t.common.stepOf(current + 1, VISIBLE_STEPS.length)}</span>
            <span className="font-medium text-app-ink">{t.steps[step]}</span>
          </div>
        </div>
        <ol className={`page flex gap-1 pb-3 ${wide ? "page-wide" : ""}`} aria-label="Progress">
          {VISIBLE_STEPS.map((s, i) => (
            <li
              key={s}
              aria-current={i === current ? "step" : undefined}
              title={t.steps[s]}
              className={`h-1 flex-1 rounded-full ${i < current ? "bg-brand" : i === current ? "bg-[image:var(--app-gradient)]" : "bg-line"}`}
            />
          ))}
        </ol>
      </header>
      <main className={`page flex-1 py-10 sm:py-12 ${wide ? "page-wide" : ""}`}>
        <h1 className="text-3xl font-semibold leading-tight tracking-tight">{title}</h1>
        {subtitle && <p className="mt-2 text-lg leading-relaxed text-app-muted">{subtitle}</p>}
        <div className="mt-8">{children}</div>
      </main>
    </div>
  );
}
