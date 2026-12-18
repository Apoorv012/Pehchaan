"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { publishSite } from "@/app/start/review-actions";
import { strings, type Lang } from "@/lib/i18n";

export function PublishBar({ id, lang, backHref }: { id: string; lang: Lang; backHref: string }) {
  const t = strings(lang).review;
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="sticky bottom-0 z-10 -mx-5 border-t border-line bg-app-bg/95 px-5 py-4 backdrop-blur">
      {error && (
        <p role="alert" className="mb-3 text-center font-medium text-red-700">
          {error}
        </p>
      )}
      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <Link href={backHref} className="rounded-full border-2 border-line bg-card px-6 py-3.5 text-center text-lg font-semibold hover:border-brand" data-agent="review.back">
          ← {t.back}
        </Link>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(null);
              const r = await publishSite(id);
              if (r?.error) setError(r.error);
            })
          }
          className="flex-1 rounded-full bg-brand px-8 py-4 text-lg font-semibold text-white shadow-md transition hover:brightness-110 disabled:opacity-60"
          data-agent="review.publish"
        >
          {pending ? t.publishing : `${t.publish} →`}
        </button>
      </div>
    </div>
  );
}
