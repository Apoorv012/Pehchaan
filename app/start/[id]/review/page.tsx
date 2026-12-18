import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Checklist } from "@/components/onboarding/review/Checklist";
import { PublishBar } from "@/components/onboarding/review/PublishBar";
import { ReviewRunner } from "@/components/onboarding/review/ReviewRunner";
import { StepShell } from "@/components/onboarding/StepShell";
import { SiteRenderer } from "@/components/SiteRenderer";
import { loadStep } from "@/lib/data/onboarding";
import { strings } from "@/lib/i18n";
import { stepPath } from "@/lib/onboarding/steps";

/** Final check: code checks + AI consolidation run once per draft, then the owner sees what was checked and publishes. */
async function Review({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const biz = await loadStep(id, "review");
  if (!biz.draft) redirect(stepPath(id, "choose"));
  const lang = biz.profile.language;
  const t = strings(lang).review;

  if (!biz.review) {
    return (
      <StepShell lang={lang} step="review" title={t.title} wide>
        <ReviewRunner id={id} lang={lang} />
      </StepShell>
    );
  }

  return (
    <StepShell lang={lang} step="review" title={t.title} subtitle={t.subtitle} wide>
      <div className="space-y-6">
        <Checklist items={biz.review.items} lang={lang} />
        <div className="overflow-hidden rounded-xl border border-line shadow-[var(--shadow-sm)]">
          <SiteRenderer doc={biz.draft} profile={biz.profile} />
        </div>
        <PublishBar id={id} lang={lang} backHref={stepPath(id, "choose")} />
      </div>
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
