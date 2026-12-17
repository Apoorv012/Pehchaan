import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { StepShell } from "@/components/onboarding/StepShell";
import { SiteRenderer } from "@/components/SiteRenderer";
import { loadStep } from "@/lib/data/onboarding";
import { strings } from "@/lib/i18n";
import { stepPath } from "@/lib/onboarding/steps";

/** For now: the merged draft, full size. The AI consolidation + checks (plan step 8) build on this page. */
async function Review({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const biz = await loadStep(id, "review");
  const lang = biz.profile.language;
  const t = strings(lang).review;
  return (
    <StepShell lang={lang} step="review" title={t.title} subtitle={t.subtitle} wide>
      <Link href={stepPath(id, "choose")} className="mb-4 inline-block rounded-full border-2 border-line px-4 py-2 font-medium" data-agent="review.back">
        ← {t.back}
      </Link>
      {biz.draft ? (
        <div className="overflow-hidden rounded-3xl border-2 border-line">
          <SiteRenderer doc={biz.draft} profile={biz.profile} />
        </div>
      ) : null}
    </StepShell>
  );
}

export default function Page({ params }: PageProps<"/start/[id]/review">) {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center text-app-muted">…</div>}>
      <Review params={params} />
    </Suspense>
  );
}
