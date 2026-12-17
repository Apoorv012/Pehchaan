"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { makeVersions } from "@/app/start/choose-actions";
import { strings, type Lang } from "@/lib/i18n";

/** Waiting screen while the 3 designs are made. Shows what's happening, not a bare spinner. */
export function Generating({ id, lang }: { id: string; lang: Lang }) {
  const t = strings(lang).choose;
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  const run = () => {
    setFailed(false);
    setStep(0);
    void makeVersions(id).then((r) => (r.ok ? router.refresh() : setFailed(true)));
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  useEffect(() => {
    if (failed) return;
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, t.makingSteps.length - 1)), 4500);
    return () => clearInterval(timer);
  }, [failed, t.makingSteps.length]);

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
          <div className="mx-auto flex w-40 justify-center gap-2" aria-hidden>
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-24 w-12 animate-pulse rounded-xl bg-brand/20" style={{ animationDelay: `${i * 200}ms` }} />
            ))}
          </div>
          <h2 className="mt-8 text-2xl font-semibold">{t.making}</h2>
          <ol className="mt-6 space-y-2 text-left">
            {t.makingSteps.map((s, i) => (
              <li key={s} className={`flex items-center gap-3 text-lg ${i <= step ? "text-app-ink" : "text-app-muted/50"}`}>
                <span className={`grid h-6 w-6 place-items-center rounded-full text-sm ${i < step ? "bg-brand text-white" : i === step ? "border-2 border-brand" : "border-2 border-line"}`}>{i < step ? "✓" : ""}</span>
                {s}
              </li>
            ))}
          </ol>
          <p className="mt-6 text-app-muted">{t.makingHint}</p>
        </>
      )}
    </div>
  );
}
