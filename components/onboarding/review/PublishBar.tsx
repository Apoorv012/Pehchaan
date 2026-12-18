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
    <div className="sticky bottom-0 z-10 -mx-5 border-t border-line bg-app-bg/90 px-5 py-4 backdrop-blur-md sm:-mx-6 sm:px-6">
      {error && (
        <p role="alert" className="mb-3 text-center text-sm font-medium text-[#c81e3a]">
          {error}
        </p>
      )}
      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <Link href={backHref} className="btn btn-secondary btn-lg" data-agent="review.back">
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
          className="btn btn-primary btn-lg flex-1"
          data-agent="review.publish"
        >
          {pending ? t.publishing : `${t.publish} →`}
        </button>
      </div>
    </div>
  );
}
