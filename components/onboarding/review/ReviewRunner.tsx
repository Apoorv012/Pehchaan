"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { runReview } from "@/app/start/review-actions";
import { strings, type Lang } from "@/lib/i18n";

/** Waiting screen while the final check runs: says what is being checked, not a bare spinner. */
export function ReviewRunner({ id, lang }: { id: string; lang: Lang }) {
  const t = strings(lang).review;
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  const run = () => {
    setFailed(false);
    setStep(0);
    void runReview(id).then((r) => (r.ok ? router.refresh() : setFailed(true)));
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  useEffect(() => {
    if (failed) return;
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, t.checkingSteps.length - 1)), 3500);
    return () => clearInterval(timer);
  }, [failed, t.checkingSteps.length]);

  return (
    <div className="mx-auto max-w-md py-12 text-center" role="status" aria-live="polite">
      {failed ? (
        <>
          <p className="text-lg font-medium text-red-800">{t.failed}</p>
          <button type="button" onClick={run} className="mt-6 rounded-full bg-brand px-8 py-3 text-lg font-semibold text-white">
            {t.retry}
          </button>
        </>
      ) : (
        <>
          <span className="mx-auto block h-14 w-14 animate-spin rounded-full border-4 border-brand/20 border-t-brand" aria-hidden />
          <h2 className="mt-8 text-2xl font-semibold">{t.checking}</h2>
          <ol className="mt-6 space-y-2 text-left">
            {t.checkingSteps.map((s, i) => (
              <li key={s} className={`flex items-center gap-3 text-lg ${i <= step ? "text-app-ink" : "text-app-muted/50"}`}>
                <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-sm ${i < step ? "bg-brand text-white" : i === step ? "border-2 border-brand" : "border-2 border-line"}`}>{i < step ? "✓" : ""}</span>
                {s}
              </li>
            ))}
          </ol>
          <p className="mt-6 text-app-muted">{t.checkingHint}</p>
        </>
      )}
    </div>
  );
}
